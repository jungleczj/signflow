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
  isReadOnlyArchiveOpportunity,
  OpportunityProjectReviewError,
} from "../../src/lib/opportunities/opportunity-project-confirmation";

import { filterAndSortOpportunities } from "./opportunity-data";
import { opportunitiesToCsv, contactsToCsv } from "./opportunity-export";
import { phoneLabel } from "./phone-label";
import { ContactsPanel } from "./contacts-panel";
import { OpportunityCards } from "./opportunity-cards";
import { OpportunityInspector } from "./opportunity-inspector";
import {
  PublicContactLookup,
  type PublicContactResult,
} from "./public-contact-lookup";
import {
  readOpportunityContacts,
  mergeContactCandidates,
  type OpportunityContactCandidate,
} from "../../src/lib/opportunities/contact-read-model";
import { DiscoveryDetails } from "./discovery-details";
import { OpportunityDiscoveryMap } from "./discovery-map";
import styles from "./discovery-workspace.module.css";
import { RegionPicker } from "./region-picker";
import {
  discoveryRegionKey,
  discoveryRegionScope,
  readRegionDirectory,
  regionLabel,
  type DiscoveryRegionDirectory,
} from "../../src/lib/opportunities/discovery-regions";
import type { PublicOpportunityPage } from "./load-public-opportunities";
import { loadMemberDiscovery } from "./load-member-discovery";
import { PermitContactsLookup } from "./permit-contacts-lookup";
import { MerchantContactsLookup } from "./merchant-contacts-lookup";
import { DirectoryContactsLookup } from "./directory-contacts-lookup";
import { discoveryViewContacts } from "./discovery-contact-scope";
import { classifyOpportunityAccessResponse } from "./preview-data";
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
}: Readonly<{
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
}>) {
  const [resolvedAccess, setResolvedAccess] = useState(access);
  const [contactSelection, setContactSelection] = useState<
    ReadonlyMap<string, OpportunityContactCandidate>
  >(new Map());
  const preview =
    resolvedAccess === "PUBLIC" || resolvedAccess === "SIGNED_IN_NO_WORKSPACE";
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlState = readOpportunityUrlState(searchParams);
  const stateRef = useRef(urlState);
  const pendingUrlRef = useRef<string | null>(null);
  const automaticRefreshAttempted = useRef(false);
  const [state, setState] = useState(urlState);
  const [inspectorId, setInspectorId] = useState<string | undefined>(
    urlState.selected,
  );
  const [savedIds, setSavedIds] = useState<ReadonlySet<string>>(new Set());
  const [savedOnly, setSavedOnly] = useState(false);
  const [contactQuery, setContactQuery] = useState("");
  const [loadingPermitContacts, setLoadingPermitContacts] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");
  const [opportunities, setOpportunities] = useState<
    readonly OpportunityRecord[]
  >([]);
  const [sourceHealth, setSourceHealth] = useState<
    readonly SourceHealthApiRow[]
  >([]);
  const [regionDirectory, setRegionDirectory] =
    useState<DiscoveryRegionDirectory | null>(null);
  const [regionDirectoryRefresh, setRegionDirectoryRefresh] = useState(0);
  const regionKey = discoveryRegionKey(state.market);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/opportunities/regions", {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("REGION_DIRECTORY_UNAVAILABLE");
        const body = await response.json();
        const directory = readRegionDirectory(
          body,
          body.mode === "LIVE" ? "LIVE" : "SNAPSHOT",
        );
        if (!controller.signal.aborted) setRegionDirectory(directory);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setRegionDirectory(null);
          setLoadState("ERROR");
        }
      });
    return () => controller.abort();
  }, [regionDirectoryRefresh]);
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
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [refreshNotice, setRefreshNotice] = useState<string | null>(null);

  const update = useCallback(
    (patch: Partial<OpportunityUrlState>) => {
      const next = { ...stateRef.current, ...patch };
      if (
        patch.query !== undefined ||
        patch.bucket !== undefined ||
        patch.sort !== undefined ||
        patch.market !== undefined
      ) {
        setInspectorId(undefined);
      }
      if (
        patch.query !== undefined ||
        patch.bucket !== undefined ||
        patch.sort !== undefined ||
        patch.market !== undefined ||
        patch.page !== undefined
      )
        setContactSelection(new Map());
      const nextUrl = opportunityUrl(next);
      const keepHistory =
        (patch.tab !== undefined && patch.tab !== stateRef.current.tab) ||
        (patch.market !== undefined &&
          patch.market !== stateRef.current.market) ||
        (patch.page !== undefined && patch.page !== stateRef.current.page) ||
        (patch.view !== undefined && patch.view !== stateRef.current.view);
      stateRef.current = next;
      pendingUrlRef.current = nextUrl;
      setState(next);
      if (keepHistory) router.push(nextUrl, { scroll: false });
      else router.replace(nextUrl, { scroll: false });
    },
    [router],
  );

  useEffect(() => {
    setContactSelection(new Map());
    setSavedIds(new Set());
    setSavedOnly(false);
    setContactQuery("");
    setInspectorId(undefined);
  }, [resolvedAccess, state.market]);
  useEffect(() => {
    const controller = new AbortController();
    const requestState = stateRef.current;
    async function load() {
      setContactSelection(new Map());
      if (!regionDirectory) return;
      const registered = regionDirectory.regions.some(
        (row) => row.key === discoveryRegionKey(requestState.market),
      );
      if (!registered) {
        setOpportunities([]);
        setSourceHealth([]);

        setLoadState("EMPTY");
        return;
      }
      if (preview) {
        setLoadState("PUBLIC_LOADING");
        try {
          const query = new URLSearchParams({
            scope: "catalog",
            region: discoveryRegionKey(requestState.market),
          });
          const response = await fetch(`/api/public-opportunities?${query}`, {
            cache: "no-store",
            signal: controller.signal,
          });
          const body = (await response.json()) as PublicOpportunityPage;
          setTraceId(
            response.headers.get("x-trace-id") ?? body.traceId ?? null,
          );
          if (!response.ok || !Array.isArray(body.items)) {
            throw new Error("PUBLIC_OPPORTUNITY_PAGE_REQUEST_FAILED");
          }
          if (controller.signal.aborted) return;
          setOpportunities(body.items);

          if (body.nextCursor || body.totalCount !== body.items.length)
            throw new Error("DISCOVERY_CATALOG_INCOMPLETE");
          setCheckedAt(body.snapshotAt ?? null);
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
        const { response, body, refreshNotice } = await loadMemberDiscovery(
          fetch,
          controller.signal,
          {
            regionKey: discoveryRegionKey(requestState.market),
            allowRefresh: () => {
              // Empty archive browsing is a read, not an Austin ingestion command.
              return false;
            },
            onRefreshing: setIsSyncing,
          },
        );
        setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
        const accessState = classifyOpportunityAccessResponse(
          response.status,
          body.code,
        );
        if (accessState) throw new OpportunityPageAccessError(accessState);
        if (
          !response.ok ||
          !Array.isArray(body.items) ||
          body.scope !== "discovery"
        )
          throw new Error("DISCOVERY_QUERY_FAILED");
        if (controller.signal.aborted) return;
        setOpportunities(body.items);
        if (refreshNotice !== undefined) setRefreshNotice(refreshNotice);

        setSourceHealth(body.sourceHealth ?? []);
        setCheckedAt(body.snapshotAt ?? null);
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
            error.state === "PREVIEW" ? "PUBLIC" : "SIGNED_IN_NO_WORKSPACE",
          );
          return;
        }
        setOpportunities([]);
        setSourceHealth([]);
        setContactSelection(new Map());

        setLoadState("ERROR");
      }
    }
    void load();
    return () => controller.abort();
  }, [preview, refreshKey, state.market, update, regionDirectory]);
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
  useEffect(() => {
    const restoreHistory = () => {
      pendingUrlRef.current = null;
      const restored = readOpportunityUrlState(
        new URLSearchParams(window.location.search),
      );
      stateRef.current = restored;
      setState(restored);
    };
    window.addEventListener("popstate", restoreHistory);
    return () => window.removeEventListener("popstate", restoreHistory);
  }, []);
  const results = useMemo(
    () =>
      filterAndSortOpportunities(opportunities, {
        query: state.query,
        bucket: state.bucket,
        sort: state.sort,
        signalType: state.signalType,
        days: state.days,
        asOf: checkedAt ?? undefined,
      }),
    [
      opportunities,
      state.query,
      state.bucket,
      state.sort,
      state.signalType,
      state.days,
      checkedAt,
    ],
  );
  const filteredResults = savedOnly
    ? results.filter((record) => savedIds.has(record.id))
    : results;
  const visibleResults = filteredResults.slice(
    (state.page - 1) * 20,
    state.page * 20,
  );
  const scopedContacts = discoveryViewContacts(
    filteredResults,
    new Set(visibleResults.map((item) => item.id)),
  );
  // Search/selection may hide WhatsApp evidence or blocked aliases.
  // Matching always uses the full already-authorized contact scope.
  const visibleContacts = scopedContacts.filter(
    (contact) =>
      !contactQuery.trim() ||
      [
        contact.name,
        contact.role,
        contact.phone ? phoneLabel(contact) : null,
        contact.email,
        contact.phone,
        contact.businessName,
        contact.merchantName,
        ...(contact.socialLinks ?? []).flatMap((link) => [
          link.platform,
          link.url,
        ]),
      ].some((value) =>
        value?.toLowerCase().includes(contactQuery.trim().toLowerCase()),
      ),
  );
  const displayResults = visibleResults;
  const legacyResearchRecords = opportunities.filter(
    (record) => !isReadOnlyArchiveOpportunity(record),
  );
  const visibleLegacyRecords = visibleResults.filter(
    (record) => !isReadOnlyArchiveOpportunity(record),
  );
  const archiveContactsOnly =
    state.tab === "contacts" && legacyResearchRecords.length === 0;
  const selectedContactIds = new Set(contactSelection.keys());
  const exportableContacts = contactSelection.size
    ? scopedContacts.filter(
        (contact) =>
          contactSelection.has(contact.id) && contact.status !== "SUPPRESSED",
      )
    : visibleContacts;
  const selectedRegion = regionDirectory?.regions.find(
    (row) => row.key === regionKey,
  );
  const regionScope =
    regionDirectory && selectedRegion
      ? discoveryRegionScope(regionDirectory, regionKey)
      : [];
  const hasArchivedLeads =
    regionDirectory?.regions.some(
      (row) => regionScope.includes(row.key) && row.archivedLeadCount > 0,
    ) ?? false;
  const unsupported =
    Boolean(regionDirectory) &&
    (!selectedRegion ||
      (!hasArchivedLeads &&
        opportunities.length === 0 &&
        !["LOADING", "PUBLIC_LOADING"].includes(loadState)));
  const contactsActive = state.tab === "contacts";
  const loading = loadState === "LOADING" || loadState === "PUBLIC_LOADING";
  const delayed =
    loadState === "PUBLIC_DEGRADED" ||
    loadState === "SOURCE_DEGRADED" ||
    loadState === "ERROR";
  const selectedMarketLabel = selectedRegion
    ? regionLabel(selectedRegion)
    : "Selected region";
  const selected = opportunities.find(({ id }) => id === state.selected);
  const inspected = opportunities.find(
    ({ id }) => id === inspectorId && id === state.selected,
  );
  function inspect(id: string) {
    setInspectorId(id);
    update({ selected: id });
  }

  function exportCurrentResults() {
    const csv = contactsActive
      ? contactsToCsv(exportableContacts, scopedContacts)
      : opportunitiesToCsv(filteredResults);
    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = contactsActive
      ? `signflow-contacts-${contactSelection.size ? "selected" : archiveContactsOnly ? "filtered" : "page-" + state.page}.csv`
      : "signflow-opportunities-filtered.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function receivePublicContacts(
    record: OpportunityRecord,
    result: PublicContactResult,
  ): number {
    const sourceKeys = new Set(
      result.sourceKeys ?? ["cms.nppes.organizations"],
    );
    const contacts = readOpportunityContacts([
      {
        ...record,
        contacts: result.contacts,
        contactEvidence: result.contactEvidence,
      },
    ]);
    setOpportunities((current) =>
      current.map((item) =>
        item.id === record.id &&
        item.organizationId === record.organizationId &&
        item.businessName === record.businessName &&
        item.address === record.address
          ? {
              ...item,
              contacts: mergeContactCandidates(item.contacts ?? [], contacts, [
                ...sourceKeys,
              ]),
              contactEvidence: [
                ...(item.contactEvidence ?? []).filter(
                  (source) => !sourceKeys.has(source.sourceKey),
                ),
                ...result.contactEvidence,
              ],
            }
          : item,
      ),
    );
    setContactSelection((current) => {
      const next = new Map(current);
      for (const [id, contact] of current) {
        if (
          contact.opportunityId === record.id &&
          sourceKeys.has(contact.provenance.sourceKey)
        ) {
          const updated = contacts.find((item) => item.id === id);
          if (updated && contact.status !== "SUPPRESSED") next.set(id, updated);
          else next.delete(id);
        }
      }
      return next;
    });
    return contacts.length;
  }

  async function syncSources() {
    if (preview || regionKey !== "US:TX:CITY:AUSTIN") {
      setRefreshKey((value) => value + 1);
      return;
    }
    automaticRefreshAttempted.current = true;
    setIsSyncing(true);
    setRefreshNotice(null);
    try {
      const response = await fetch("/api/sources/sync?mode=recent", {
        method: "POST",
        credentials: "same-origin",
      });
      const body = (await response.json()) as {
        traceId?: string;
        hasMoreSources?: number;
        failedSources?: number;
      };
      setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
      if (!response.ok) throw new Error("SOURCE_SYNC_REQUEST_FAILED");
      setRefreshNotice(
        body.hasMoreSources
          ? "Recent records were checked, but some updates remain incomplete. Available results are shown; try refreshing later."
          : "Recent records checked. Discover uses source event dates from the last 30 days.",
      );
      setRefreshKey((value) => value + 1);
    } catch {
      setRefreshNotice(
        "Recent updates could not complete. Previously collected records remain visible with their original dates.",
      );
      setLoadState("SOURCE_DEGRADED");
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
      <main
        className={`opportunity-page product-page ${styles.workspace}`}
        data-testid="opportunity-workspace"
      >
        <header className={styles.heading}>
          <div>
            <h1>Opportunities</h1>
            <p>Find the right storefront. Reach the right person.</p>
          </div>
          <button
            className="button secondary"
            type="button"
            disabled={
              unsupported ||
              loading ||
              (contactsActive
                ? !exportableContacts.some(
                    (contact) => contact.status !== "SUPPRESSED",
                  )
                : !displayResults.length)
            }
            onClick={exportCurrentResults}
          >
            {contactsActive
              ? contactSelection.size
                ? `Export ${exportableContacts.length} selected contacts`
                : "Export contacts CSV"
              : "Export filtered opportunities"}
          </button>
        </header>

        <section className={styles.coverage} aria-label="Market coverage">
          <RegionPicker
            directory={regionDirectory}
            value={state.market}
            onChange={(key) =>
              update({ market: key, page: 1, selected: undefined })
            }
            onRetry={() => setRegionDirectoryRefresh((value) => value + 1)}
          />
          <span className={styles.coverageStatus}>
            {unsupported || !hasArchivedLeads
              ? "Not connected"
              : delayed
                ? "Updates delayed"
                : "Limited coverage"}
          </span>
          <span>
            {!hasArchivedLeads
              ? "Registered sources are listed for this area. Verified opportunity collection is not connected yet."
              : `Collected public permit signals for ${selectedMarketLabel}. Coverage is limited to registered sources.`}
          </span>
          <details className={styles.coverageDetails}>
            <summary>View coverage</summary>
            <div>
              <strong>
                {selectedMarketLabel} ·{" "}
                {hasArchivedLeads ? "limited coverage" : "sources registered"}
              </strong>
              <p>
                {preview
                  ? "Collected public records from the last 30 days are shown."
                  : "Your workspace shows previously collected permit and registration signals; check each source date."}{" "}
                A source record does not confirm that a business still needs a
                sign supplier.
              </p>
              {regionDirectory ? (
                <p>
                  {
                    regionDirectory.regions.filter(
                      (row) => row.type === "STATE",
                    ).length
                  }{" "}
                  states / DC and{" "}
                  {
                    regionDirectory.regions.filter(
                      (row) => row.type === "CITY" || row.type === "COUNTY",
                    ).length
                  }{" "}
                  registered cities / counties.{" "}
                  {regionDirectory.mode === "SNAPSHOT"
                    ? "Directory snapshot"
                    : "Directory updated"}
                  :{" "}
                  {new Date(regionDirectory.capturedAt).toLocaleDateString(
                    "en-US",
                  )}
                  .
                </p>
              ) : null}
              <p>
                {preview
                  ? publicDataStatusLabel(loadState)
                  : loadState === "SOURCE_DEGRADED"
                    ? "Updates delayed — refresh recent records"
                    : "Recent source records"}{" "}
                ·{" "}
                {preview
                  ? "Public records, read only"
                  : sourceHealthTimestamp(sourceHealth)}
              </p>
              <p>
                Opening dates, supplier choice and decision-makers may be
                unavailable. Uncovered cities are never reported as zero
                opportunities.
              </p>
            </div>
          </details>
        </section>
        <div
          className={styles.tabs}
          role="tablist"
          aria-label="Opportunity workspace"
        >
          <button
            role="tab"
            id="discover-tab"
            aria-selected={!contactsActive}
            aria-controls="opportunity-tab-panel"
            onClick={() => update({ tab: "discover" })}
          >
            <SignalIcon /> Discover
          </button>
          <button
            role="tab"
            id="contacts-tab"
            aria-selected={contactsActive}
            aria-controls="opportunity-tab-panel"
            onClick={() => update({ tab: "contacts" })}
          >
            <ContactIcon /> Contacts
          </button>
        </div>
        {refreshNotice ? (
          <p className={styles.refreshNotice} role="status">
            {refreshNotice}
          </p>
        ) : null}
        {!unsupported && checkedAt ? (
          <p className={styles.checkedAt}>
            Checked {formatTimestamp(checkedAt)} · Events from the last 30 days
            · Supplier availability unconfirmed
          </p>
        ) : null}
        {!unsupported ? (
          <OperationalState
            state={loadState}
            traceId={traceId}
            apiErrorDetail={apiErrorDetail}
          />
        ) : null}

        {!unsupported ? (
          <>
            <div className={styles.filters} aria-label="Opportunity controls">
              <label className="search-control">
                <SearchIcon />
                <span className="sr-only">
                  {contactsActive
                    ? "Search found contacts"
                    : "Search opportunities"}
                </span>
                <input
                  type="search"
                  maxLength={200}
                  aria-label={
                    contactsActive
                      ? "Search found contacts"
                      : "Search opportunities"
                  }
                  value={contactsActive ? contactQuery : state.query}
                  placeholder={
                    contactsActive
                      ? "Search contact, email or phone…"
                      : "Search business, address, signal…"
                  }
                  onChange={(event) => {
                    if (contactsActive) setContactQuery(event.target.value);
                    else
                      update({
                        query: event.target.value,
                        page: 1,
                        selected: undefined,
                      });
                  }}
                />
              </label>
              <label className="select-control">
                <span className="sr-only">Opportunity type</span>
                <select
                  aria-label="Opportunity type"
                  value={state.signalType ?? "ALL"}
                  onChange={(event) =>
                    update({
                      signalType:
                        event.target.value === "ALL"
                          ? undefined
                          : (event.target
                              .value as OpportunityUrlState["signalType"]),
                      page: 1,
                      selected: undefined,
                    })
                  }
                >
                  <option value="ALL">All opportunity types</option>
                  <option value="TENANT_IMPROVEMENT">
                    Storefront renovation
                  </option>
                  <option value="SIGN_PERMIT">Sign permit</option>
                </select>
              </label>
              <label className="select-control">
                <span className="sr-only">Signal date</span>
                <select
                  aria-label="Signal date"
                  value={state.days ?? 30}
                  onChange={(event) =>
                    update({
                      days: Number(event.target.value) as 7 | 14 | 30,
                      page: 1,
                      selected: undefined,
                    })
                  }
                >
                  <option value="30">Last 30 days</option>
                  <option value="14">Last 14 days</option>
                  <option value="7">Last 7 days</option>
                </select>
              </label>
              <label className="select-control">
                <span className="sr-only">Filter by score</span>
                <select
                  aria-label="Filter by score"
                  value={state.bucket}
                  onChange={(event) =>
                    update({
                      bucket: event.target
                        .value as OpportunityUrlState["bucket"],
                      page: 1,
                      selected: undefined,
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
                      sort: event.target.value as OpportunityUrlState["sort"],
                      page: 1,
                      selected: undefined,
                    })
                  }
                >
                  <option value="score-desc">Top score</option>
                  <option value="newest">Newest signal</option>
                  <option value="distance">Nearest first</option>
                </select>
              </label>
              <button
                className={styles.clear}
                type="button"
                disabled={
                  !state.query &&
                  !state.signalType &&
                  !state.days &&
                  state.bucket === "ALL" &&
                  state.sort === "score-desc" &&
                  !savedOnly &&
                  !contactQuery
                }
                onClick={() => {
                  setSavedOnly(false);
                  setContactQuery("");
                  update({
                    query: "",
                    signalType: undefined,
                    days: undefined,
                    bucket: "ALL",
                    sort: "score-desc",
                    page: 1,
                    selected: undefined,
                  });
                }}
              >
                <span className="sr-only">Clear filters</span>
                <Icon>
                  <path d="M4 5h16l-6 7v6l-4 2v-8ZM17 17l4 4m0-4-4 4" />
                </Icon>
              </button>
            </div>
            <div className={styles.resultsToolbar}>
              <div
                className={styles.quickFilters}
                role="group"
                aria-label="Opportunity selection"
              >
                <button
                  aria-pressed={state.bucket === "HOT" && !savedOnly}
                  onClick={() => {
                    setSavedOnly(false);
                    update({ bucket: "HOT", page: 1, selected: undefined });
                  }}
                >
                  Priority
                </button>
                <button
                  aria-pressed={state.bucket === "ALL" && !savedOnly}
                  onClick={() => {
                    setSavedOnly(false);
                    update({ bucket: "ALL", page: 1, selected: undefined });
                  }}
                >
                  All opportunities
                </button>
                {!contactsActive ? (
                  <button
                    aria-pressed={savedOnly}
                    title="Saved for this visit"
                    onClick={() => {
                      setSavedOnly((value) => !value);
                      update({ page: 1, selected: undefined });
                    }}
                  >
                    Saved ·{" "}
                    {results.filter((record) => savedIds.has(record.id)).length}
                  </button>
                ) : null}
              </div>
              <span className={styles.resultCount} aria-live="polite">
                {loading
                  ? "Loading…"
                  : archiveContactsOnly
                    ? `${filteredResults.length} ${filteredResults.length === 1 ? "opportunity" : "opportunities"}`
                    : `${visibleResults.length} of ${filteredResults.length} opportunities · Page ${state.page}`}
              </span>
              {!contactsActive ? (
                <div
                  className={styles.displaySwitch}
                  role="group"
                  aria-label="View"
                >
                  <button
                    aria-label="Map view"
                    aria-pressed={state.view === "map"}
                    onClick={() => update({ view: "map" })}
                  >
                    <MapIcon />
                  </button>
                  <button
                    aria-label="List view"
                    aria-pressed={state.view === "list"}
                    onClick={() => update({ view: "list" })}
                  >
                    <ListIcon />
                  </button>
                </div>
              ) : (
                <button
                  className={styles.clear}
                  disabled={!contactSelection.size}
                  onClick={() => setContactSelection(new Map())}
                >
                  Clear selection
                  {contactSelection.size ? ` (${contactSelection.size})` : ""}
                </button>
              )}
              {
                <button
                  className={styles.clear}
                  disabled={isSyncing}
                  onClick={() => void syncSources()}
                >
                  {isSyncing
                    ? "Checking recent records…"
                    : "Refresh opportunities"}
                </button>
              }
            </div>
            {!contactsActive && state.view === "map" ? (
              <div
                className={styles.mobileSwitch}
                role="group"
                aria-label="Mobile display mode"
              >
                <button
                  aria-pressed={mobileView === "list"}
                  onClick={() => setMobileView("list")}
                >
                  <ListIcon /> List
                </button>
                <button
                  aria-pressed={mobileView === "map"}
                  onClick={() => setMobileView("map")}
                >
                  <MapIcon /> Map
                </button>
              </div>
            ) : null}

            <div
              id="opportunity-tab-panel"
              role="tabpanel"
              aria-labelledby={contactsActive ? "contacts-tab" : "discover-tab"}
            >
              {!preview &&
              !loading &&
              !unsupported &&
              legacyResearchRecords.length > 0 ? (
                <>
                  <MerchantContactsLookup
                    records={legacyResearchRecords}
                    visibleRecords={visibleLegacyRecords}
                    hidden={!contactsActive}
                    onResult={receivePublicContacts}
                    onOpenOpportunity={(id) => {
                      update({ tab: "discover", selected: id });
                      setInspectorId(id);
                    }}
                  />
                  <DirectoryContactsLookup
                    records={legacyResearchRecords}
                    visibleRecords={visibleLegacyRecords}
                    hidden={!contactsActive}
                    onResult={receivePublicContacts}
                    onOpenOpportunity={(id) => {
                      update({ tab: "discover", selected: id });
                      setInspectorId(id);
                    }}
                  />
                </>
              ) : null}
              {contactsActive ? (
                <>
                  <ContactsPanel
                    contacts={visibleContacts}
                    relatedContacts={scopedContacts}
                    opportunities={filteredResults}
                    selectedIds={selectedContactIds}
                    onSelectionChange={(id, checked) =>
                      setContactSelection((current) => {
                        const next = new Map(current);
                        const contact = visibleContacts.find(
                          (contact) => contact.id === id,
                        );
                        if (
                          checked &&
                          contact &&
                          contact.status !== "SUPPRESSED"
                        )
                          next.set(id, contact);
                        else next.delete(id);
                        return next;
                      })
                    }
                    onOpenOpportunity={(id) => {
                      update({ tab: "discover", selected: id });
                      setInspectorId(id);
                    }}
                    loading={loading || loadingPermitContacts}
                    publicLookupAvailable
                  />
                  {!loading ? (
                    <PermitContactsLookup
                      records={visibleLegacyRecords}
                      onResult={receivePublicContacts}
                      onLoadingChange={setLoadingPermitContacts}
                    />
                  ) : null}
                  <PublicContactLookup
                    key={`${state.market}:${state.page}:${state.query}:${state.bucket}`}
                    records={visibleLegacyRecords}
                    onResult={receivePublicContacts}
                  />
                </>
              ) : (
                <section
                  className={`workspace-grid ${styles.layout} ${state.view === "list" ? "list-view" : ""}`}
                  data-mobile-view={mobileView}
                >
                  <OpportunityCards
                    records={displayResults}
                    showContactDetails={state.view === "list"}
                    contactAccess={
                      preview || resolvedAccess === "SESSION_PENDING"
                        ? "RESTRICTED"
                        : "AVAILABLE"
                    }
                    selectedId={selected?.id}
                    savedIds={savedIds}
                    onSelect={inspect}
                    onSave={(id) =>
                      setSavedIds((current) => {
                        const next = new Set(current);
                        if (next.has(id)) next.delete(id);
                        else next.add(id);
                        return next;
                      })
                    }
                  />
                  {state.view === "map" ? (
                    <OpportunityDiscoveryMap
                      records={filteredResults}
                      selectedId={selected?.id}
                      onSelect={(id) => {
                        if (id === state.selected) inspect(id);
                        else
                          update({
                            selected: id,
                            page:
                              Math.floor(
                                filteredResults.findIndex(
                                  (record) => record.id === id,
                                ) / 20,
                              ) + 1,
                          });
                      }}
                    />
                  ) : null}
                </section>
              )}
            </div>
            {!archiveContactsOnly && (
              <nav className={styles.pagination} aria-label="Opportunity pages">
                <span>
                  {contactsActive
                    ? "Merchant contacts across filtered opportunities · permit contacts from this page"
                    : "Map shows all filtered opportunities"}
                </span>
                <button
                  className="button secondary"
                  disabled={loading || state.page === 1}
                  onClick={() =>
                    update({
                      page: Math.max(1, state.page - 1),
                      selected: undefined,
                    })
                  }
                >
                  ← Previous
                </button>
                <span>Page {state.page}</span>
                <button
                  className="button secondary"
                  disabled={
                    loading || !(state.page * 20 < filteredResults.length)
                  }
                  onClick={() =>
                    update({ page: state.page + 1, selected: undefined })
                  }
                >
                  Next →
                </button>
              </nav>
            )}
          </>
        ) : (
          <section className={styles.unavailable} role="status">
            <h2>{selectedMarketLabel} is not connected yet</h2>
            <p>
              This is a coverage limit, not a claim that there are no
              opportunities here.
            </p>
            <button
              className="button secondary"
              onClick={() =>
                update({ market: "austin", page: 1, selected: undefined })
              }
            >
              View Austin opportunities
            </button>
          </section>
        )}
        <OpportunityInspector
          open={!!inspected}
          title={inspected?.businessName ?? "Opportunity details"}
          kicker={inspected?.signal}
          subtitle={inspected?.address}
          onClose={() => setInspectorId(undefined)}
        >
          {inspected ? (
            <OpportunityDetail
              key={inspected.id}
              id={`opportunity-detail-${inspected.id}`}
              record={inspected}
              saved={savedIds.has(inspected.id)}
              onSave={() =>
                setSavedIds((current) => {
                  const next = new Set(current);
                  if (next.has(inspected.id)) next.delete(inspected.id);
                  else next.add(inspected.id);
                  return next;
                })
              }
              preview={preview}
              workspaceSetupRequired={
                resolvedAccess === "SIGNED_IN_NO_WORKSPACE"
              }
            />
          ) : null}
        </OpportunityInspector>
      </main>
    </ApplicationShell>
  );
}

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
        <span>
          No sample opportunities are substituted for unavailable tenant data.
        </span>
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

function OpportunityDetail({
  record,
  saved,
  onSave,
  preview,
  workspaceSetupRequired,
}: Readonly<{
  id: string;
  record: OpportunityRecord;
  saved: boolean;
  onSave: () => void;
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
  const readOnlyArchive = isReadOnlyArchiveOpportunity(record);
  const projectEntryPath = readOnlyArchive
    ? `/projects/new?${new URLSearchParams({
        discoveryLead: record.id,
        region: (
          record as OpportunityRecord & { discovery: { regionKey: string } }
        ).discovery.regionKey,
      })}`
    : `/opportunities?${new URLSearchParams({ selected: record.id })}`;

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
    if (readOnlyArchive) {
      router.push(projectEntryPath);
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
        if (error.code === "ARCHIVE_READ_ONLY") {
          setConversionMessage(
            "This is a read-only research archive. Adopt it into the workspace before creating a Project.",
          );
        } else {
          setConversionMessage(
            `Opportunity was not confirmed (${error.code}, ${error.status}). Trace ${error.traceId ?? "unavailable"}.`,
          );
        }
      } else {
        setConversionMessage(
          "Project was not created. Retry from this Opportunity.",
        );
      }
    }
  }

  return (
    <DiscoveryDetails
      record={record}
      saved={saved}
      onSave={onSave}
      projectAction={
        <div>
          {" "}
          <div className="project-conversion-actions">
            {preview ? (
              <a
                className="button primary full"
                href={`${workspaceSetupRequired ? "/onboarding" : "/login"}?next=${encodeURIComponent(projectEntryPath)}`}
              >
                {workspaceSetupRequired
                  ? "Create workspace to save"
                  : "Sign in to create a Project"}
              </a>
            ) : (
              <button
                aria-label={
                  preview
                    ? workspaceSetupRequired
                      ? "Create a workspace to save this Project"
                      : "Sign in to create a Project"
                    : projectId
                      ? "Open project"
                      : readOnlyArchive
                        ? "Create project"
                        : record.stage === "CONFIRMED"
                          ? "Create project"
                          : "Confirm & create project"
                }
                className="button primary full"
                disabled={
                  conversionState === "SUBMITTING" ||
                  preview ||
                  (!preview &&
                    !["NEW", "REVIEW", "CONFIRMED"].includes(record.stage))
                }
                onClick={() => void createOrOpenProject()}
              >
                {preview
                  ? workspaceSetupRequired
                    ? "Create workspace to save"
                    : "Sign in to create a Project"
                  : projectId
                    ? "Open project"
                    : readOnlyArchive
                      ? conversionState === "SUBMITTING"
                        ? "Adopting & creating…"
                        : "Create project"
                      : conversionState === "SUBMITTING"
                        ? "Confirming & creating…"
                        : record.stage === "CONFIRMED"
                          ? "Create project"
                          : "Confirm & create project"}
              </button>
            )}
            {!preview && readOnlyArchive ? (
              <p className="project-conversion-result" role="status">
                Review the client and site details before creating your Project.
              </p>
            ) : null}
          </div>
          {!preview &&
          !["NEW", "REVIEW", "CONFIRMED"].includes(record.stage) ? (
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
        </div>
      }
    />
  );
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
  return latest ? `Updated ${formatTimestamp(latest)}` : "No update recorded";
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
function ContactIcon() {
  return (
    <Icon>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 4a5 5 0 0 1 3 5" />
    </Icon>
  );
}
