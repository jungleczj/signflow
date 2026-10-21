"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { ApplicationShell } from "../application-shell";
import type { WorkspaceAccess } from "../../src/lib/auth/workspace-access";
import type { AccountIdentity } from "../../src/lib/auth/account-presentation";
import {
  convertConfirmedOpportunity,
  OpportunityConversionError,
} from "../../src/lib/projects/opportunity-conversion";
import {
  ProjectCreationError,
  submitProjectCreation,
} from "../../src/lib/projects/project-client";
import {
  confirmOpportunityForProject,
  OpportunityProjectReviewError,
} from "../../src/lib/opportunities/opportunity-project-confirmation";

import { filterAndSortOpportunities } from "./opportunity-data";
import { opportunitiesToCsv } from "./opportunity-export";
import { OpportunityMap } from "./google-opportunity-map";
import type { OpportunityPage } from "./load-all-pages";
import type { PublicOpportunityPage } from "./load-public-opportunities";
import {
  classifyOpportunityAccessResponse,
} from "./preview-data";
import {
  completeSourceSync,
  type SourceSyncBatch,
} from "./complete-source-sync";
import type {
  OpportunityRecord,
  SourceHealthApiRow,
} from "../../src/lib/opportunities/read-model";
import {
  opportunityUrl,
  readOpportunityUrlState,
  type OpportunityUrlState,
} from "./url-state";
import { opportunityApiErrorDetail } from "./opportunity-api-error";

export function OpportunityWorkspace({
  access,
  accountIdentity,
}: Readonly<{ access: WorkspaceAccess; accountIdentity: AccountIdentity | null }>) {
  const [resolvedAccess, setResolvedAccess] = useState(access);
  const preview =
    resolvedAccess === "PUBLIC" ||
    resolvedAccess === "SIGNED_IN_NO_WORKSPACE";
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlState = readOpportunityUrlState(searchParams);
  const stateRef = useRef(urlState);
  const pendingUrlRef = useRef<string | null>(null);
  const publicPageCursors = useRef<Map<number, string | null>>(
    new Map([[1, null]]),
  );
  const organizationPageCursors = useRef<
    Map<number, OpportunityPage["nextCursor"]>
  >(new Map([[1, null]]));
  const [state, setState] = useState(urlState);
  const [opportunities, setOpportunities] = useState<
    readonly OpportunityRecord[]
  >([]);
  const [sourceHealth, setSourceHealth] = useState<
    readonly SourceHealthApiRow[]
  >([]);
  const [organizationRole, setOrganizationRole] = useState(
    preview ? "read only" : "member",
  );
  const [loadState, setLoadState] = useState<
    | "LOADING"
    | "PUBLIC_LOADING"
    | "PUBLIC_READY"
    | "PUBLIC_DEGRADED"
    | "READY"
    | "EMPTY"
    | "SOURCE_DISABLED"
    | "SOURCE_DEGRADED"
    | "PREVIEW"
    | "PERMISSION_DENIED"
    | "ERROR"
  >(preview ? "PUBLIC_LOADING" : "LOADING");
  const [traceId, setTraceId] = useState<string | null>(null);
  const [apiErrorDetail, setApiErrorDetail] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [publicTotalCount, setPublicTotalCount] = useState(0);

  const update = useCallback((patch: Partial<OpportunityUrlState>) => {
    const next = { ...stateRef.current, ...patch };
    const nextUrl = opportunityUrl(next);
    stateRef.current = next;
    pendingUrlRef.current = nextUrl;
    setState(next);
    router.replace(nextUrl, { scroll: false });
  }, [router]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (preview) {
        setLoadState("PUBLIC_LOADING");
        try {
          const cursor = publicPageCursors.current.get(state.page);
          if (state.page > 1 && cursor === undefined) {
            update({ page: 1, selected: undefined });
            return;
          }
          const query = new URLSearchParams({ limit: "20" });
          if (cursor) query.set("cursor", cursor);
          const response = await fetch(
            `/api/public-opportunities?${query}`,
            { cache: "no-store", signal: controller.signal },
          );
          const body = (await response.json()) as PublicOpportunityPage;
          setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
          if (!response.ok || !Array.isArray(body.items)) {
            throw new Error("PUBLIC_OPPORTUNITY_PAGE_REQUEST_FAILED");
          }
          if (controller.signal.aborted) return;
          setOpportunities(body.items);
          setPublicTotalCount(body.totalCount ?? body.items.length);
          setHasNextPage(Boolean(body.nextCursor));
          if (body.nextCursor) {
            publicPageCursors.current.set(state.page + 1, body.nextCursor);
          }
          setOrganizationRole("read only");
          setLoadState(
            body.degradedSources.length ? "PUBLIC_DEGRADED" : "PUBLIC_READY",
          );
        } catch {
          if (controller.signal.aborted) return;
          setOpportunities([]);
          setOrganizationRole("read only");
          setLoadState("ERROR");
        }
        return;
      }
      setLoadState("LOADING");
      try {
        const cursor = organizationPageCursors.current.get(state.page);
        if (state.page > 1 && cursor === undefined) {
          update({ page: 1, selected: undefined });
          return;
        }
        const query = new URLSearchParams({
          limit: "50",
          revision: String(refreshKey),
        });
        if (cursor) {
          query.set("afterCreatedAt", cursor.createdAt);
          query.set("afterId", cursor.id);
        }
        const response = await fetch(`/api/opportunities?${query}`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const body = (await response.json()) as OpportunityApiResponse;
        setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
        setApiErrorDetail(response.ok ? null : opportunityApiErrorDetail(body));
        const accessState = classifyOpportunityAccessResponse(response.status, body.code);
        if (accessState) throw new OpportunityPageAccessError(accessState);
        if (!response.ok || !Array.isArray(body.items)) {
          throw new Error("OPPORTUNITY_PAGE_REQUEST_FAILED");
        }
        if (controller.signal.aborted) return;
        setOpportunities(body.items);
        setHasNextPage(Boolean(body.nextCursor));
        if (body.nextCursor) {
          organizationPageCursors.current.set(state.page + 1, body.nextCursor);
        }
        setSourceHealth(body.sourceHealth ?? []);
        setOrganizationRole(body.organization?.role ?? "member");
        setResolvedAccess("MEMBER");
        setLoadState(body.state ?? "READY");
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof OpportunityPageAccessError) {
          setOpportunities([]);
          setSourceHealth([]);
          setOrganizationRole("read only");
          setResolvedAccess(
            error.state === "PREVIEW"
              ? "PUBLIC"
              : "SIGNED_IN_NO_WORKSPACE",
          );
          return;
        }
        setLoadState("ERROR");
      }
    }
    void load();
    return () => controller.abort();
  }, [preview, refreshKey, state.page, update]);
  useEffect(() => {
    const latestUrlState = readOpportunityUrlState(searchParams);
    const latestUrl = opportunityUrl(latestUrlState);
    if (pendingUrlRef.current && latestUrl !== pendingUrlRef.current) return;
    if (latestUrl === pendingUrlRef.current) pendingUrlRef.current = null;
    if (latestUrl !== opportunityUrl(stateRef.current)) {
      stateRef.current = latestUrlState;
      setState(latestUrlState);
    }
  }, [searchParams]);
  const results = useMemo(
    () =>
      filterAndSortOpportunities(opportunities, {
        query: state.query,
        bucket: state.bucket,
        sort: state.sort,
      }),
    [opportunities, state.query, state.bucket, state.sort],
  );
  const visibleResults = results;
  const selected = opportunities.find(({ id }) => id === state.selected);

  function exportCurrentResults() {
    const blob = new Blob([opportunitiesToCsv(results)], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `signflow-opportunities-page-${state.page}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function syncSources() {
    setIsSyncing(true);
    try {
      const result = await completeSourceSync(async () => {
        const response = await fetch("/api/sources/sync", {
          method: "POST",
          credentials: "same-origin",
        });
        const body = (await response.json()) as SourceSyncBatch;
        setTraceId(response.headers.get("x-trace-id") ?? body.traceId);
        if (!response.ok) throw new Error("SOURCE_SYNC_REQUEST_FAILED");
        return body;
      });
      setTraceId(result.traceId);
      setRefreshKey((value) => value + 1);
    } catch {
      setLoadState("ERROR");
    } finally {
      setIsSyncing(false);
    }
  }

  return (
    <ApplicationShell
      active="opportunities"
      organizationName="SignFlow"
      organizationRole={organizationRole}
      opportunityCount={opportunities.length}
      breadcrumb={["Opportunities"]}
      access={resolvedAccess}
      accountIdentity={accountIdentity}
      signInNext="/opportunities"
    >
      <main className="opportunity-page" data-testid="opportunity-workspace">
          <header className="page-header">
            <div>
              <div className="eyebrow-row">
                <span className="eyebrow-dot" />
                Opportunity intelligence
              </div>
              <h1>Opportunities</h1>
              <p>Review nearby business signals before the window closes.</p>
            </div>
            <button
              className="button primary"
              disabled={!results.length}
              onClick={() => {
                const next =
                  results.find((record) => record.bucket === "HOT") ??
                  results[0];
                if (next) update({ selected: next.id });
              }}
            >
              View top opportunity
            </button>
          </header>

          <OperationalState
            state={loadState}
            traceId={traceId}
            apiErrorDetail={apiErrorDetail}
          />

          <section
            className={`source-health ${preview ? "preview" : ""}`}
            aria-label="Opportunity list status"
          >
            <span className="status-dot" />
            <strong>
              {preview
                ? publicDataStatusLabel(loadState)
                : opportunityDataStatusLabel(sourceHealth)}
            </strong>
            <span>
              {preview
                ? `${publicTotalCount.toLocaleString("en-US")} prioritized opportunities`
                : sourceHealthTimestamp(sourceHealth)}
            </span>
            <span className="source-health-spacer" />
            {preview ? (
              <span className="preview-access-note">
                Qualified and duplicate-checked before pagination
              </span>
            ) : (
              <button
                className="text-button"
                disabled={isSyncing}
                onClick={() => void syncSources()}
              >
                {isSyncing ? "Refreshing…" : "Refresh opportunities"}
              </button>
            )}
          </section>

          <div className="toolbar" aria-label="Opportunity controls">
            <label className="search-control">
              <SearchIcon />
              <span className="sr-only">Search opportunities</span>
              <input
                type="search"
                aria-label="Search opportunities"
                value={state.query}
                placeholder="Search business, address, signal…"
                onChange={(event) => update({ query: event.target.value, page: 1, selected: undefined })}
              />
            </label>
            <label className="select-control">
              <span className="sr-only">Filter by score</span>
              <select
                aria-label="Filter by score"
                value={state.bucket}
                onChange={(event) =>
                  update({
                    bucket: event.target.value as OpportunityUrlState["bucket"], page: 1, selected: undefined,
                  })
                }
              >
                <option value="ALL">All scores</option>
                <option value="HOT">Hot · 75+</option>
                <option value="REVIEW">Review · 55–74</option>
                <option value="NURTURE">Nurture · 35–54</option>
              </select>
            </label>
            <label className="select-control">
              <span className="sr-only">Sort opportunities</span>
              <select
                aria-label="Sort opportunities"
                value={state.sort}
                onChange={(event) =>
                  update({
                    sort: event.target.value as OpportunityUrlState["sort"], page: 1, selected: undefined,
                  })
                }
              >
                <option value="score-desc">Highest score</option>
                <option value="newest">Newest signal</option>
                <option value="distance">Nearest first</option>
              </select>
            </label>
            <div className="view-switcher" role="group" aria-label="View">
              <button
                aria-label="Map view"
                aria-pressed={state.view === "map"}
                onClick={() => update({ view: "map" })}
              >
                <MapIcon /> Map
              </button>
              <button
                aria-label="List view"
                aria-pressed={state.view === "list"}
                onClick={() => update({ view: "list" })}
              >
                <ListIcon /> List
              </button>
            </div>
            <button className="button secondary" type="button" disabled={!results.length} onClick={exportCurrentResults}>Export current page</button>
          </div>

          <section
            className={`workspace-grid ${state.view === "list" ? "list-view" : ""}`}
          >
            <OpportunityList
              records={visibleResults}
              totalCount={opportunities.length}
              page={state.page}
              hasNextPage={hasNextPage}
              selectedRecord={selected}
              onSelect={(id) => update({ selected: id })}
              onClose={() => update({ selected: undefined })}
              onPreviousPage={() => update({ page: Math.max(1, state.page - 1), selected: undefined })}
              onNextPage={() => update({ page: state.page + 1, selected: undefined })}
              preview={preview}
              workspaceSetupRequired={resolvedAccess === "SIGNED_IN_NO_WORKSPACE"}
              livePublic={
                loadState === "PUBLIC_LOADING" ||
                loadState === "PUBLIC_READY" ||
                loadState === "PUBLIC_DEGRADED"
              }
            />
            {state.view === "map" ? (
              <OpportunityMap
                records={results}
                selectedId={selected?.id}
                preview={loadState === "PREVIEW"}
                livePublic={
                  loadState === "PUBLIC_LOADING" ||
                  loadState === "PUBLIC_READY" ||
                  loadState === "PUBLIC_DEGRADED"
                }
              />
            ) : null}
          </section>
      </main>
    </ApplicationShell>
  );
}

type OpportunityApiResponse = Readonly<{
  state?: "READY" | "EMPTY" | "SOURCE_DISABLED" | "SOURCE_DEGRADED";
  organization?: Readonly<{ name: string; role: string }>;
  items?: readonly OpportunityRecord[];
  sourceHealth?: readonly SourceHealthApiRow[];
  traceId?: string;
  code?: string;
  resource?: string;
  nextCursor?: Readonly<{ createdAt: string; id: string }> | null;
}>;

class OpportunityPageAccessError extends Error {
  constructor(readonly state: "PREVIEW" | "PERMISSION_DENIED") {
    super(state);
  }
}

function OperationalState({
  state,
  traceId,
  apiErrorDetail,
}: Readonly<{
  state:
    | "LOADING"
    | "PUBLIC_LOADING"
    | "PUBLIC_READY"
    | "PUBLIC_DEGRADED"
    | "READY"
    | "EMPTY"
    | "SOURCE_DISABLED"
    | "SOURCE_DEGRADED"
    | "PREVIEW"
    | "PERMISSION_DENIED"
    | "ERROR";
  traceId: string | null;
  apiErrorDetail: string | null;
}>) {
  if (state === "LOADING" || state === "PUBLIC_LOADING") {
    return (
      <section
        className="operational-state"
        role="status"
        aria-label="Loading opportunities"
      >
        {state === "PUBLIC_LOADING"
          ? "Loading a ranked page from live public sources…"
          : "Loading verified opportunity data…"}
      </section>
    );
  }
  if (state === "PERMISSION_DENIED") {
    return (
      <section
        className="operational-state error"
        role="alert"
        aria-label="Opportunity access denied"
      >
        <strong>Sign in to load your organization&apos;s opportunities.</strong>
        <span>This workspace never falls back to shared demo data.</span>
        <span className="operational-action preview-access-note">
          Live access starts from the landing page
        </span>
      </section>
    );
  }
  if (state === "PREVIEW") {
    return (
      <section
        className="operational-state preview"
        role="status"
        aria-label="Public opportunity preview"
      >
        <strong>Sign in to load organization opportunities.</strong>
        <span>No sample opportunities are substituted for unavailable tenant data.</span>
        <span className="operational-action preview-access-note">
          Live access starts from the landing page
        </span>
      </section>
    );
  }
  if (state === "PUBLIC_DEGRADED") {
    return (
      <section
        className="operational-state warning"
        role="alert"
        aria-label="Opportunity data partially available"
      >
        <strong>Some recent opportunities could not finish loading.</strong>
        <span>Available opportunities remain searchable and reviewable.</span>
      </section>
    );
  }
  if (state === "ERROR") {
    return (
      <section
        className="operational-state error"
        role="alert"
        aria-label="Opportunity query failed"
      >
        <strong>Opportunity data could not be loaded.</strong>
        <span>
          {apiErrorDetail ? `${apiErrorDetail}. ` : ""}
          Retry the request. Trace {traceId ?? "unavailable"}.
        </span>
      </section>
    );
  }
  if (state === "SOURCE_DISABLED") {
    return (
      <section
        className="operational-state warning"
        role="alert"
        aria-label="Opportunity source unavailable"
      >
        <strong>All configured discovery sources are disabled.</strong>
        <span>
          Enable an approved source before expecting new opportunities.
        </span>
      </section>
    );
  }
  if (state === "SOURCE_DEGRADED") {
    return (
      <section
        className="operational-state warning"
        role="alert"
        aria-label="Opportunity source degraded"
      >
        <strong>Some opportunity sources need attention.</strong>
        <span>Existing evidence remains available for human review.</span>
      </section>
    );
  }
  if (state === "EMPTY") {
    return (
      <section
        className="operational-state"
        role="status"
        aria-label="No opportunities discovered"
      >
        <strong>No verified opportunities yet.</strong>
        <span>New records will appear after an approved source run.</span>
      </section>
    );
  }
  return null;
}

function OpportunityList({
  records,
  totalCount,
  page,
  hasNextPage,
  selectedRecord,
  onSelect,
  onClose,
  onPreviousPage,
  onNextPage,
  preview,
  workspaceSetupRequired,
  livePublic,
}: Readonly<{
  records: readonly OpportunityRecord[];
  totalCount: number;
  page: number;
  hasNextPage: boolean;
  selectedRecord?: OpportunityRecord;
  onSelect: (id: string) => void;
  onClose: () => void;
  onPreviousPage: () => void;
  onNextPage: () => void;
  preview: boolean;
  workspaceSetupRequired: boolean;
  livePublic: boolean;
}>) {
  return (
    <section className="opportunity-list" aria-label="Opportunity results">
      <div className="list-heading">
        <span>
          <strong>{totalCount} opportunities on page {page}</strong>
          <small>
            {preview
              ? livePublic
                ? "Live public records · read only"
                : "Offline public fallback"
              : "Verified source records"}
          </small>
        </span>
      </div>
      {records.length ? (
        <div className="list-scroll">
          {records.map((record) => {
            const isSelected = selectedRecord?.id === record.id;
            const detailId = `opportunity-detail-${record.id}`;

            return (
              <div
                key={record.id}
                className={`opportunity-list-item ${isSelected ? "expanded" : ""}`}
              >
                <button
                  className={`opportunity-row ${isSelected ? "selected" : ""}`}
                  aria-label={`${record.businessName} opportunity`}
                  aria-pressed={isSelected}
                  aria-expanded={isSelected}
                  aria-controls={detailId}
                  onClick={() => onSelect(record.id)}
                >
                  <span
                    className={`score-badge ${record.bucket.toLowerCase()}`}
                  >
                    <strong>{record.score ?? "—"}</strong>
                    <small>{record.bucket}</small>
                  </span>
                  <span className="row-copy">
                    <span className="row-title">
                      <strong>{record.businessName}</strong>
                      <span>
                        {record.distance === null
                          ? "Distance unavailable"
                          : `${record.distance.toFixed(1)} mi`}
                      </span>
                    </span>
                    <span className="row-address">{record.address}</span>
                    <span className="row-meta">
                      <span className="signal-chip">{record.signal}</span>
                      <span>{formatTimestamp(record.signalDate)}</span>
                      <span>
                        {record.sourceCount}{" "}
                        {record.sourceCount === 1 ? "source" : "sources"}
                      </span>
                    </span>
                  </span>
                  <ChevronIcon />
                </button>
                {isSelected ? (
                  <OpportunityDetail
                    key={record.id}
                    id={detailId}
                    record={record}
                    onClose={onClose}
                    preview={preview}
                    workspaceSetupRequired={workspaceSetupRequired}
                  />
                ) : null}
              </div>
            );
          })}
          <div className="opportunity-pagination" aria-label="Opportunity pages">
            <button className="button secondary" type="button" disabled={page === 1} onClick={onPreviousPage}>← Previous</button>
            <span>Page {page}</span>
            <button className="button secondary" type="button" disabled={!hasNextPage} onClick={onNextPage}>Next →</button>
          </div>
        </div>
      ) : (
        <div className="empty-state">
          <SearchIcon />
          <h2>No matching opportunities</h2>
          <p>Clear a filter or search a different business name.</p>
        </div>
      )}
    </section>
  );
}

function OpportunityDetail({
  id,
  record,
  onClose,
  preview,
  workspaceSetupRequired,
}: Readonly<{
  id: string;
  record: OpportunityRecord;
  onClose: () => void;
  preview: boolean;
  workspaceSetupRequired: boolean;
}>) {
  const router = useRouter();
  const [projectId, setProjectId] = useState<string | null>(null);
  const [conversionState, setConversionState] = useState<
    "IDLE" | "SUBMITTING" | "READY" | "ERROR"
  >("IDLE");
  const [conversionMessage, setConversionMessage] = useState<string | null>(
    null,
  );
  const evidenceDialog = useRef<HTMLDialogElement>(null);
  const evidenceTrigger = useRef<HTMLButtonElement>(null);
  const evidenceClose = useRef<HTMLButtonElement>(null);

  function openEvidence() {
    evidenceDialog.current?.showModal();
    requestAnimationFrame(() => evidenceClose.current?.focus());
  }

  async function createOrOpenProject() {
    if (projectId) {
      router.push(
        `/projects/${projectId}?originOpportunityId=${encodeURIComponent(record.id)}`,
      );
      return;
    }
    if (preview) {
      setConversionState("ERROR");
      setConversionMessage(
        workspaceSetupRequired
          ? "Create a workspace when you are ready to save this as a Project."
          : "Sign in to create a real Project. No sample Project was created.",
      );
      return;
    }
    setConversionState("SUBMITTING");
    setConversionMessage(null);
    try {
      const confirmedOpportunity = await confirmOpportunityForProject(record);
      const result = await convertConfirmedOpportunity(
        confirmedOpportunity,
        submitProjectCreation,
      );
      setProjectId(result.projectId);
      setConversionState("READY");
      setConversionMessage(
        result.replayed
          ? "The existing Project is ready to open."
          : "Project created. Open the shared workspace to continue.",
      );
    } catch (error) {
      setConversionState("ERROR");
      if (error instanceof OpportunityConversionError) {
        setConversionMessage(
          error.code === "OPPORTUNITY_NOT_CONFIRMED"
            ? "Confirm this Opportunity before creating a Project."
            : "Complete the Opportunity address before creating a Project.",
        );
      } else if (error instanceof ProjectCreationError) {
        setConversionMessage(
          `Project was not created (${error.code}). Trace ${error.traceId ?? "unavailable"}.`,
        );
      } else if (error instanceof OpportunityProjectReviewError) {
        setConversionMessage(
          `Opportunity was not confirmed. Trace ${error.traceId ?? "unavailable"}.`,
        );
      } else {
        setConversionMessage("Project was not created. Retry from this Opportunity.");
      }
    }
  }

  return (
    <aside
      id={id}
      className="detail-panel inline-detail"
      aria-label="Opportunity detail"
    >
      <div className="detail-toolbar">
        <span>Review details</span>
        <button
          className="icon-button"
          aria-label="Close opportunity detail"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className="detail-scroll">
        <section className="detail-section signal-summary">
          <div className="section-title">
            <h3>Why now</h3>
            <span>{formatTimestamp(record.signalDate)}</span>
          </div>
          <div className="timeline-item">
            <span className="timeline-icon">
              <SignalIcon />
            </span>
            <div>
              <strong>{record.signal}</strong>
              <p>
                This opportunity is backed by the source record shown below.
                Missing source fields are never inferred.
              </p>
            </div>
          </div>
          <OpportunitySourceSummary record={record} />
          <button
            ref={evidenceTrigger}
            className="button secondary full"
            onClick={openEvidence}
          >
            View source evidence <span>{record.sourceCount}</span>
          </button>
        </section>
        <section className="detail-section">
          <div className="section-title">
            <h3>Score</h3>
            <span>Deterministic</span>
          </div>
          <div className="score-summary">
            <span className={`score-ring ${record.bucket.toLowerCase()}`}>
              <strong>{record.score ?? "—"}</strong>
              <small>/100</small>
            </span>
            <span>
              <strong>
                {record.bucket === "HOT" ? "High intent" : "Needs review"}
              </strong>
              <small>Deterministic score</small>
            </span>
          </div>
        </section>
        <section className="detail-section project-conversion">
          <div className="section-title">
            <h3>Project</h3>
            <span>One click</span>
          </div>
          <p className="project-conversion-copy">
            Create a project with this business, location, and source evidence.
            This click is the human confirmation.
          </p>
          <div className="project-conversion-actions">
            <button
              aria-label={
                preview
                  ? workspaceSetupRequired
                    ? "Create a workspace to save this Project"
                    : "Sign in to create a Project"
                  : projectId
                  ? "Open project"
                  : record.stage === "CONFIRMED"
                    ? "Create project"
                    : "Confirm & create project"
              }
               className="button primary full"
              disabled={
                conversionState === "SUBMITTING" ||
                preview ||
                (!preview && !["NEW", "REVIEW", "CONFIRMED"].includes(record.stage))
              }
              onClick={() => void createOrOpenProject()}
            >
              {preview
                ? workspaceSetupRequired
                  ? "Create workspace to save"
                  : "Sign in to create a Project"
                : projectId
                  ? "Open project"
                : conversionState === "SUBMITTING"
                  ? "Confirming & creating…"
                  : record.stage === "CONFIRMED"
                    ? "Create project"
                    : "Confirm & create project"}
            </button>
          </div>
          {!preview && !["NEW", "REVIEW", "CONFIRMED"].includes(record.stage) ? (
            <p className="project-conversion-result" role="status">
              This Opportunity cannot be converted from its current state.
            </p>
          ) : null}
          {conversionMessage ? (
            <p
              className={`project-conversion-result ${conversionState === "ERROR" ? "error" : ""}`}
              role={conversionState === "ERROR" ? "alert" : "status"}
              aria-label="Project conversion preview"
            >
              {conversionMessage}
            </p>
          ) : null}
        </section>
      </div>
      <dialog
        ref={evidenceDialog}
        aria-label="Source evidence"
        className="evidence-dialog"
        onClose={() => evidenceTrigger.current?.focus()}
        onCancel={(event) => {
          event.preventDefault();
          evidenceDialog.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            evidenceDialog.current?.close();
          }
        }}
      >
        <div className="dialog-header">
          <div>
            <span className="eyebrow-row">
              <span className="eyebrow-dot" />
              Immutable evidence
            </span>
            <h2>Source evidence</h2>
          </div>
          <button
            ref={evidenceClose}
            className="icon-button"
            aria-label="Close evidence"
            onClick={() => evidenceDialog.current?.close()}
          >
            ×
          </button>
        </div>
        <div className="evidence-list">
          {record.evidence.length ? (
            record.evidence.map((item) => (
              <article key={item.signalId} className="evidence-card">
                <div>
                  <strong>{item.source}</strong>
                  <span
                    className={preview ? "preview-badge" : "verified-badge"}
                  >
                    {preview ? "Public source" : "Verified"}
                  </span>
                </div>
                <dl>
                  <div>
                    <dt>Record ID</dt>
                    <dd>{item.recordId}</dd>
                  </div>
                  <div>
                    <dt>Observed</dt>
                    <dd>{item.observedAt}</dd>
                  </div>
                  <div>
                    <dt>Raw hash</dt>
                    <dd>
                      <code>{item.rawHash}</code>
                    </dd>
                  </div>
                  <div>
                    <dt>License</dt>
                    <dd>{item.license}</dd>
                  </div>
                </dl>
                <a href={item.url} target="_blank" rel="noreferrer">
                  Open source data table ↗
                </a>
              </article>
            ))
          ) : (
            <div className="empty-state">
              <h3>No evidence attached</h3>
              <p>
                This opportunity cannot be confirmed until provenance is
                complete.
              </p>
            </div>
          )}
        </div>
      </dialog>
    </aside>
  );
}

function OpportunitySourceSummary({
  record,
}: Readonly<{ record: OpportunityRecord }>) {
  const primary =
    record.evidence.find(
      (item) =>
        item.applicationDecision &&
        item.applicationDecision !== "Not applicable" &&
        item.applicationDecision !== "Source data did not provide",
    ) ?? record.evidence[0];
  const missing = "Source data did not provide";

  return (
    <div className="opportunity-source-summary" aria-label="Source status summary">
      <dl>
        <div>
          <dt>Published / effective</dt>
          <dd>{primary?.publishedAt ? formatTimestamp(primary.publishedAt) : missing}</dd>
        </div>
        <div>
          <dt>Application decision</dt>
          <dd>{primary?.applicationDecision ?? missing}</dd>
        </div>
        <div>
          <dt>Source record status</dt>
          <dd>{primary?.recordStatus ?? missing}</dd>
        </div>
        <div>
          <dt>Opportunity workflow</dt>
          <dd>{formatEnumValue(record.stage)}</dd>
        </div>
        <div>
          <dt>Permit / application no.</dt>
          <dd>{primary?.permitNumber ?? primary?.recordId ?? missing}</dd>
        </div>
        <div>
          <dt>Source agency</dt>
          <dd>{primary?.source ?? missing}</dd>
        </div>
        <div>
          <dt>Last observed</dt>
          <dd>{primary?.observedAt ? formatTimestamp(primary.observedAt) : missing}</dd>
        </div>
      </dl>
      {primary?.url ? (
        <a href={primary.url} target="_blank" rel="noreferrer">
          Open original source ↗
        </a>
      ) : null}
    </div>
  );
}

function formatEnumValue(value: string): string {
  return value
    .split("_")
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`)
    .join(" ");
}

function opportunityDataStatusLabel(rows: readonly SourceHealthApiRow[]): string {
  if (!rows.length) return "Opportunity status unavailable";
  const active = rows.filter(
    (row) =>
      row.source_status === "enabled" && row.license_decision !== "DISABLED",
  );
  const healthy = active.filter((row) => row.status === "HEALTHY").length;
  if (!active.length) return "Opportunity updates paused";
  if (healthy === active.length) {
    return "Opportunities up to date";
  }
  return "Some opportunities may be delayed";
}

function publicDataStatusLabel(
  state:
    | "LOADING"
    | "PUBLIC_LOADING"
    | "PUBLIC_READY"
    | "PUBLIC_DEGRADED"
    | "READY"
    | "EMPTY"
    | "SOURCE_DISABLED"
    | "SOURCE_DEGRADED"
    | "PREVIEW"
    | "PERMISSION_DENIED"
    | "ERROR",
): string {
  if (state === "PUBLIC_LOADING") return "Updating opportunities";
  if (state === "PUBLIC_READY") return "Live opportunities";
  if (state === "PUBLIC_DEGRADED") return "Partial opportunity coverage";
  return "Opportunity data unavailable";
}

function sourceHealthTimestamp(rows: readonly SourceHealthApiRow[]): string {
  const latest = rows
    .flatMap((row) => [
      row.last_success_at,
      row.last_attempt_at,
      row.updated_at,
    ])
    .filter((value): value is string => Boolean(value))
    .sort((left, right) => Date.parse(right) - Date.parse(left))[0];
  return latest
    ? `Updated ${formatTimestamp(latest)}`
    : "No update recorded";
}

function formatTimestamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year:
      date.getUTCFullYear() === new Date().getUTCFullYear()
        ? undefined
        : "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function Icon({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}
function SearchIcon() {
  return (
    <Icon>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </Icon>
  );
}
function MapIcon() {
  return (
    <Icon>
      <path d="m3 6 5-3 8 3 5-3v15l-5 3-8-3-5 3Z" />
      <path d="M8 3v15M16 6v15" />
    </Icon>
  );
}
function ListIcon() {
  return (
    <Icon>
      <path d="M8 6h13M8 12h13M8 18h13" />
      <path d="M3 6h.01M3 12h.01M3 18h.01" />
    </Icon>
  );
}
function SignalIcon() {
  return (
    <Icon>
      <path d="M12 18h.01M8.5 14.5a5 5 0 0 1 7 0M5 11a10 10 0 0 1 14 0" />
    </Icon>
  );
}
function ChevronIcon() {
  return (
    <Icon>
      <path d="m9 18 6-6-6-6" />
    </Icon>
  );
}
