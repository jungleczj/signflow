"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { checkProgress, type ChecklistSnapshot } from "@signflow/workflow-core";

import { ApplicationShell } from "../../application-shell";
import { projectStatusFromEvidence } from "../project-list-model";
import type { WorkspaceAccess } from "../../../src/lib/auth/workspace-access";
import type { AccountIdentity } from "../../../src/lib/auth/account-presentation";
import {
  projectArtifactStatus,
  projectDisplayName,
  projectStageFromValue,
  projectStageHref,
  projectVisibleStages,
  type ProjectStageKey,
  type ProjectVisibleStage,
  type ProjectWorkspaceView,
} from "../project-ui-model";
import {
  linkProjectOpportunity,
  projectOpportunityLinkKey,
  unlinkProjectOpportunity,
} from "../../../src/lib/projects/project-link-http";
import {
  retainActiveProjectMapId,
  type ProjectMapLocation,
} from "../project-map-model";
import {
  gateProjectStageDraft,
  projectStageDraftFromEvents,
  type ProjectDraftAction,
  type ProjectStageDraft,
  type ProjectStageEvent,
} from "./project-stage-drafts";
import { submitProjectWorkflowAction } from "../../../src/lib/projects/project-workflow-client";
import { loadMockupWorkspace } from "../../../src/lib/projects/mockup-client";
import { subscribeProjectArtifactChanges } from "../../../src/lib/projects/project-artifacts-events";
import {
  loadSurveyPhotoDetail,
  type SurveyPhotoDetailRecord,
} from "../../../src/lib/projects/survey-photo-client";
import { loadSurveyChecklist } from "../../../src/lib/projects/survey-checklist-client";
import { ProjectMockupWorkspace } from "./project-mockup-workspace";
import type { MockupWorkspace } from "../../../src/lib/projects/mockup-read-model";
import { ProjectSignForm } from "./project-sign-form";
import { ProjectOverview } from "./project-overview";
import { SignPinIcon, type SignAppearance } from "../sign-map-editor";
import {
  currentOverviewMockupCount,
  currentSignMockupDisplay,
  currentMockupSignCoverage,
  currentPricingReadyConcepts,
  currentSurveyOverviewEvidence,
  projectOverviewSummary,
  projectSurveyCardState,
  type CurrentSurveyOverviewEvidence,
  type ProjectSurveyCardState,
} from "./project-overview-model";

export type WorkspaceScreenData = Omit<ProjectWorkspaceView, "signs"> &
  Readonly<{
    clientName: string;
    address: string;
    notes: string;
    location: ProjectMapLocation;
    maps: readonly Readonly<{
      id: string;
      label: string;
      type: string;
      assetHash: string | null;
    }>[];
    signs: readonly Readonly<{
      id: string;
      name: string;
      color: string;
      shape: "MONUMENT" | "WALL" | "PYLON" | "DIAMOND";
      border: boolean;
      pinLabel: string;
      placements: readonly Readonly<{
        mapId: string;
        x: number;
        y: number;
      }>[];
    }>[];
    contacts: readonly Readonly<{
      id: string;
      name: string;
      role: "PRIMARY" | "ADDITIONAL";
      email: string;
      phone: string;
    }>[];
    surveyors: readonly Readonly<{
      id: string;
      kind: "ROSTER" | "MEMBER";
      rosterId: string | null;
      userId: string | null;
      email: string | null;
      status: "active" | "disabled" | null;
      assignedAt: string | null;
    }>[];
    createdAt: string | null;
    updatedAt: string | null;
    opportunityLinks: readonly Readonly<{
      id: string;
      opportunityId: string;
      businessName: string;
      role: "ORIGIN" | "RELATED";
    }>[];
    stageEvents: readonly ProjectStageEvent[];
  }>;

type OverviewSectionId =
  | "project-details"
  | "site-survey"
  | "mockups"
  | "proposals";

const PROJECT_SECTION_SCROLL_MS = 420;
const OVERVIEW_SECTION_BY_STAGE: Readonly<
  Partial<Record<ProjectStageKey, OverviewSectionId>>
> = {
  details: "project-details",
  survey: "site-survey",
  mockups: "mockups",
  proposal: "proposals",
};
const PROJECT_STATUS_OPTIONS = [
  "Needs Survey",
  "Survey in Progress",
  "Survey Complete",
  "In Design",
  "Proposal Ready",
  "Deal Won",
  "Completed",
  "Deal Lost",
] as const;

export function ProjectBackLink() {
  return (
    <Link className="back-link" href="/projects">
      ← Back to Projects
    </Link>
  );
}

export function ProjectWorkspaceScreen({
  projectId,
  access,
  accountIdentity,
}: Readonly<{
  projectId: string;
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
}>) {
  const [resolvedAccess, setResolvedAccess] = useState(access);
  const router = useRouter();
  const searchParams = useSearchParams();
  const preview =
    resolvedAccess === "PUBLIC" || resolvedAccess === "SIGNED_IN_NO_WORKSPACE";
  const canLoadTenantData =
    resolvedAccess === "SESSION_PENDING" || resolvedAccess === "MEMBER";
  const [workspace, setWorkspace] = useState<WorkspaceScreenData | null>(null);
  const [signPresentation, setSignPresentation] = useState<Readonly<{
    projectId: string;
    signs: readonly SignAppearance[];
  }> | null>(null);
  const handleSignAppearanceChange = useCallback(
    (signs: readonly SignAppearance[]) => {
      setSignPresentation({ projectId, signs });
    },
    [projectId],
  );
  const [state, setState] = useState<
    "LOADING" | "READY" | "AUTH_REQUIRED" | "ACCESS_DENIED" | "ERROR"
  >(canLoadTenantData ? "LOADING" : "AUTH_REQUIRED");
  const [activeStage, setActiveStage] = useState<ProjectStageKey>(() =>
    projectStageFromValue(searchParams.get("stage")),
  );
  const [activeMapId, setActiveMapId] = useState("satellite");
  const [traceId, setTraceId] = useState<string | null>(null);
  const [linkState, setLinkState] = useState<"IDLE" | "SAVING" | "ERROR">(
    "IDLE",
  );
  const [linkError, setLinkError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  useEffect(() => {
    if (!canLoadTenantData) return;
    return subscribeProjectArtifactChanges(projectId, () =>
      setRefreshKey((value) => value + 1),
    );
  }, [canLoadTenantData, projectId]);
  const [workflowState, setWorkflowState] = useState<
    "IDLE" | "SAVING" | "ERROR"
  >("IDLE");
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [mockupWorkspace, setMockupWorkspace] =
    useState<MockupWorkspace | null>(null);
  const [surveyPhotoDetails, setSurveyPhotoDetails] = useState<Readonly<{
    projectId: string;
    byRootId: Readonly<Record<string, SurveyPhotoDetailRecord | null>>;
  }> | null>(null);
  const [surveyChecklist, setSurveyChecklist] =
    useState<ChecklistSnapshot | null>(null);
  const [surveyChecklistError, setSurveyChecklistError] = useState<
    string | null
  >(null);
  const [pendingOverviewSection, setPendingOverviewSection] =
    useState<Readonly<{
      id: OverviewSectionId;
      animate: boolean;
    }> | null>(null);
  const [headerMenu, setHeaderMenu] = useState<"status" | "actions" | null>(
    null,
  );
  const [headerMessage, setHeaderMessage] = useState<string | null>(null);
  const initialHashHandled = useRef(false);
  const headerMenuRoot = useRef<HTMLDivElement>(null);
  const handleMockupWorkspaceChange = useCallback(
    (next: MockupWorkspace | null) => setMockupWorkspace(next),
    [],
  );

  useEffect(() => {
    if (!canLoadTenantData) return;
    const controller = new AbortController();
    void loadSurveyChecklist(projectId, controller.signal)
      .then((snapshot) => {
        if (controller.signal.aborted) return;
        setSurveyChecklist(snapshot);
        setSurveyChecklistError(null);
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        setSurveyChecklist(null);
        setSurveyChecklistError(
          reason instanceof Error ? reason.message : "SURVEY_CHECKLIST_FAILED",
        );
      });
    return () => controller.abort();
  }, [canLoadTenantData, projectId, refreshKey, activeStage]);

  useEffect(() => {
    if (!canLoadTenantData) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          `/api/projects/${encodeURIComponent(projectId)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          },
        );
        const body = (await response.json()) as {
          workspace?: unknown;
          traceId?: string;
          code?: string;
        };
        setTraceId(response.headers.get("x-trace-id") ?? body.traceId ?? null);
        if (response.status === 401) {
          setResolvedAccess("PUBLIC");
          setState("AUTH_REQUIRED");
          return;
        }
        if (response.status === 403) {
          setState("ACCESS_DENIED");
          return;
        }
        if (!response.ok || !body.workspace) throw new Error();
        const normalized = workspaceFromApi(body.workspace);
        setResolvedAccess("MEMBER");
        setWorkspace(normalized);
        setActiveMapId((current) =>
          retainActiveProjectMapId(current, normalized.maps),
        );
        setState("READY");
        setWorkflowState("IDLE");
      } catch {
        if (!controller.signal.aborted) setState("ERROR");
      }
    }
    void load();
    return () => controller.abort();
  }, [canLoadTenantData, projectId, refreshKey]);

  useEffect(() => {
    if (!workspace || resolvedAccess !== "MEMBER") return;
    let active = true;
    void loadMockupWorkspace(projectId)
      .then((next) => {
        if (active) setMockupWorkspace(next);
      })
      .catch(() => {
        if (active) setMockupWorkspace(null);
      });
    return () => {
      active = false;
    };
  }, [projectId, refreshKey, resolvedAccess, workspace]);

  const surveyProjectionPhotos = useMemo(
    () => mockupWorkspace?.signs.flatMap((sign) => sign.photos) ?? [],
    [mockupWorkspace],
  );
  useEffect(() => {
    if (!mockupWorkspace) return;
    let active = true;
    if (surveyProjectionPhotos.length === 0) {
      setSurveyPhotoDetails({ projectId, byRootId: {} });
      return () => {
        active = false;
      };
    }
    void Promise.all(
      surveyProjectionPhotos.map(async (photo) => {
        const rootId = photo.originalPhotoVersionId ?? photo.id;
        try {
          return [
            rootId,
            await loadSurveyPhotoDetail(projectId, rootId),
          ] as const;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setSurveyPhotoDetails({
        projectId,
        byRootId: Object.fromEntries(
          entries.filter(
            (entry): entry is readonly [string, SurveyPhotoDetailRecord] =>
              entry !== null,
          ),
        ),
      });
    });
    return () => {
      active = false;
    };
  }, [mockupWorkspace, projectId, surveyProjectionPhotos]);

  const stageDraft = useMemo(
    () =>
      projectStageDraftFromEvents(
        workspace?.stageEvents ?? [],
        new Set((workspace?.signs ?? []).map((sign) => sign.id)),
      ),
    [workspace?.stageEvents, workspace?.signs],
  );

  const visibleSigns = useMemo(
    () =>
      signPresentation?.projectId === projectId
        ? signPresentation.signs
        : (workspace?.signs ?? []),
    [projectId, signPresentation, workspace?.signs],
  );
  const currentSurveyEvidence = useMemo(
    () =>
      currentSurveyOverviewEvidence(
        visibleSigns,
        mockupWorkspace?.signs ?? [],
        surveyPhotoDetails?.projectId === projectId
          ? surveyPhotoDetails.byRootId
          : {},
      ),
    [visibleSigns, mockupWorkspace, surveyPhotoDetails, projectId],
  );
  const surveyPhotoCount = currentSurveyEvidence.photos.length;
  const surveyCard: ProjectSurveyCardState | null = mockupWorkspace
    ? projectSurveyCardState({
        signCount: visibleSigns.length,
        readySignCount: currentSurveyEvidence.readySignCount,
        activePhotoCount: surveyPhotoCount,
        checklist: surveyChecklist
          ? checkProgress(surveyChecklist.items)
          : null,
        surveySaved: stageDraft.survey.saved,
      })
    : null;
  const surveyComplete = surveyCard?.complete ?? false;
  const projectStatus =
    workspace &&
    mockupWorkspace &&
    surveyChecklist &&
    surveyPhotoDetails?.projectId === projectId
      ? projectStatusFromEvidence({
          milestone: workspace.project.currentMilestone,
          signCount: visibleSigns.length,
          readySignCount: currentSurveyEvidence.readySignCount,
          activePhotoCount: surveyPhotoCount,
          checkedCount: checkProgress(surveyChecklist.items).completed,
          checklistCount: surveyChecklist.items.length,
          hasCurrentMockup: mockupWorkspace.signs.some(
            (sign) =>
              currentSignMockupDisplay(
                { ...sign, concepts: [] },
                currentSurveyEvidence,
              ).count > 0,
          ),
        })
      : null;
  const currentPricingReady =
    mockupWorkspace?.signs.some(
      (sign) =>
        currentPricingReadyConcepts(sign, currentSurveyEvidence).length > 0,
    ) ?? false;
  const visibleStageDraft = useMemo(
    () =>
      gateProjectStageDraft(stageDraft, {
        surveyComplete,
        currentPricingReady,
      }),
    [stageDraft, surveyComplete, currentPricingReady],
  );

  const stages = useMemo<readonly ProjectVisibleStage[]>(() => {
    const mockupSignCoverage = currentMockupSignCoverage(
      visibleSigns,
      mockupWorkspace?.signs ?? [],
      currentSurveyEvidence,
    );
    const persisted = workspace
      ? projectVisibleStages(
          workspace,
          projectArtifactStatus({
            hasSurveyPhoto: surveyPhotoCount > 0,
            hasSiteConditions: surveyComplete,
            hasAcceptedRenderedConcept: false,
            hasCompleteMockupCoverage: mockupSignCoverage.complete,
          }),
        )
      : [];
    return persisted;
  }, [
    currentSurveyEvidence,
    mockupWorkspace,
    surveyComplete,
    surveyPhotoCount,
    workspace,
    visibleSigns,
  ]);
  const overviewSummary = useMemo(() => {
    const rendered = currentOverviewMockupCount(
      mockupWorkspace?.signs ?? [],
      currentSurveyEvidence,
    );
    const pricingReady =
      mockupWorkspace?.signs.reduce(
        (count, sign) =>
          count +
          currentPricingReadyConcepts(sign, currentSurveyEvidence).length,
        0,
      ) ?? 0;
    const mockupSignCoverage = currentMockupSignCoverage(
      visibleSigns,
      mockupWorkspace?.signs ?? [],
      currentSurveyEvidence,
    );
    return projectOverviewSummary({
      signCount: visibleSigns.length,
      surveyorCount: workspace?.surveyors.length ?? 0,
      surveySaved: stageDraft.survey.saved,
      surveyComplete,
      surveyPhotoCount,
      selectedConcept: stageDraft.mockup.selectedConcept,
      renderedConceptCount: rendered,
      pricingReadyConceptCount: pricingReady,
      mockupSignCoverage,
      proposalPublished: stageDraft.proposal.published,
      agreementExecuted: stageDraft.proposal.executed,
    });
  }, [
    currentSurveyEvidence,
    mockupWorkspace,
    stageDraft,
    surveyComplete,
    surveyPhotoCount,
    workspace,
    visibleSigns,
  ]);

  const selectStage = useCallback(
    (stage: ProjectStageKey) => {
      setActiveStage(stage);
      router.replace(projectStageHref(projectId, stage), { scroll: false });
    },
    [projectId, router],
  );

  useEffect(() => {
    function closeHeaderMenu(event: PointerEvent) {
      if (headerMenuRoot.current?.contains(event.target as Node)) return;
      setHeaderMenu(null);
    }
    function closeHeaderMenuWithKeyboard(event: KeyboardEvent) {
      if (event.key === "Escape") setHeaderMenu(null);
    }
    document.addEventListener("pointerdown", closeHeaderMenu);
    document.addEventListener("keydown", closeHeaderMenuWithKeyboard);
    return () => {
      document.removeEventListener("pointerdown", closeHeaderMenu);
      document.removeEventListener("keydown", closeHeaderMenuWithKeyboard);
    };
  }, []);

  const jumpToOverviewSection = useCallback(
    (stage: ProjectStageKey, animate: boolean) => {
      const id = OVERVIEW_SECTION_BY_STAGE[stage];
      if (!id) {
        selectStage(stage);
        return;
      }
      setPendingOverviewSection({ id, animate });
      setActiveStage("details");
      router.replace(`${projectStageHref(projectId, "details")}#${id}`, {
        scroll: false,
      });
    },
    [projectId, router, selectStage],
  );

  useEffect(() => {
    if (!workspace || initialHashHandled.current) return;
    initialHashHandled.current = true;
    const id = window.location.hash.slice(1) as OverviewSectionId;
    if (Object.values(OVERVIEW_SECTION_BY_STAGE).includes(id)) {
      setActiveStage("details");
      setPendingOverviewSection({ id, animate: false });
    }
  }, [workspace]);

  useEffect(() => {
    if (activeStage !== "details" || !pendingOverviewSection) return;
    let cancelled = false;
    let frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(pendingOverviewSection.id);
      if (!target) return;
      const destination = Math.max(
        0,
        window.scrollY + target.getBoundingClientRect().top - 90,
      );
      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      if (!pendingOverviewSection.animate || reduceMotion) {
        window.scrollTo(0, destination);
        setPendingOverviewSection(null);
        return;
      }
      const start = window.scrollY;
      const distance = destination - start;
      const startedAt = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const progress = Math.min(
          1,
          (now - startedAt) / PROJECT_SECTION_SCROLL_MS,
        );
        const eased = 1 - Math.pow(1 - progress, 3);
        window.scrollTo(0, start + distance * eased);
        if (progress < 1) {
          frame = window.requestAnimationFrame(tick);
        } else {
          setPendingOverviewSection(null);
        }
      };
      frame = window.requestAnimationFrame(tick);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
    };
  }, [activeStage, pendingOverviewSection]);

  useEffect(() => {
    if (!workspace || stages.some((stage) => stage.key === activeStage)) return;
    selectStage("details");
  }, [activeStage, selectStage, stages, workspace]);

  async function applyStageAction(action: ProjectDraftAction) {
    if (!workspace || workflowState === "SAVING") return;
    setWorkflowState("SAVING");
    setWorkflowError(null);
    try {
      await submitProjectWorkflowAction({
        projectId,
        expectedVersion: workspace.project.version,
        action: action.type,
        payload: workflowPayload(action),
      });
    } catch (error) {
      setWorkflowState("ERROR");
      setWorkflowError(
        error instanceof Error
          ? `${error.message}. Refresh the Project and try again.`
          : "Project workflow action failed.",
      );
    }
  }

  async function changeOpportunityLink(
    action: "LINK" | "UNLINK",
    opportunityId: string,
  ) {
    if (!workspace || preview || linkState === "SAVING") return;
    setLinkState("SAVING");
    setLinkError(null);
    try {
      const expectedVersion = workspace.project.version;
      const key = projectOpportunityLinkKey(
        action,
        workspace.project.id,
        opportunityId,
        expectedVersion,
      );
      const result =
        action === "LINK"
          ? await linkProjectOpportunity(
              workspace.project.id,
              opportunityId,
              expectedVersion,
              key,
            )
          : await unlinkProjectOpportunity(
              workspace.project.id,
              opportunityId,
              expectedVersion,
              key,
            );
      setWorkspace((current) => {
        if (!current) return current;
        const opportunityLinks =
          action === "LINK"
            ? [
                ...current.opportunityLinks,
                {
                  id: `related-${opportunityId}`,
                  opportunityId,
                  businessName: `Opportunity ${opportunityId}`,
                  role: "RELATED" as const,
                },
              ]
            : current.opportunityLinks.filter(
                (link) => link.opportunityId !== opportunityId,
              );
        return {
          ...current,
          project: { ...current.project, version: result.resultingVersion },
          opportunityLinks,
        };
      });
      setLinkState("IDLE");
    } catch (error) {
      const code =
        error instanceof Error ? error.message : "PROJECT_LINK_UNEXPECTED";
      setLinkError(`${code}. Refresh the Project and try again.`);
      setLinkState("ERROR");
    }
  }

  function openProjectAdministration() {
    setHeaderMenu(null);
    setActiveStage("details");
    router.replace(
      `${projectStageHref(projectId, "details")}#project-administration`,
      { scroll: false },
    );
    window.requestAnimationFrame(() => {
      const administration = document.getElementById(
        "project-administration",
      ) as HTMLDetailsElement | null;
      if (!administration) return;
      administration.open = true;
      administration.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    });
  }

  return (
    <ApplicationShell
      active="projects"
      organizationName="SignFlow"
      organizationRole={resolvedAccess === "MEMBER" ? "member" : "read only"}
      breadcrumb={[
        "Projects",
        workspace
          ? projectDisplayName({
              clientName: workspace.clientName,
              name: workspace.project.name,
            })
          : "Project",
      ]}
      access={resolvedAccess}
      accountIdentity={accountIdentity}
      signInNext={`/projects/${projectId}`}
      variant="project-reference"
    >
      <main
        className="project-page project-workspace-page"
        data-survey-drilldown={activeStage === "survey" || undefined}
      >
        {state === "LOADING" ? (
          <div
            className="workspace-skeleton"
            aria-busy="true"
            aria-label="Loading Project workspace"
          >
            <div className="skeleton-block skeleton-title" />
            <div className="skeleton-block skeleton-content" />
          </div>
        ) : null}
        {state === "AUTH_REQUIRED" ? (
          <div className="operational-state preview" role="status">
            <strong>
              {resolvedAccess === "SIGNED_IN_NO_WORKSPACE"
                ? "Create a workspace to open saved Projects."
                : "Sign in to open this real Project."}
            </strong>
            <span>No sample Project workspace is substituted.</span>
            {resolvedAccess === "SIGNED_IN_NO_WORKSPACE" ? (
              <Link className="button secondary" href="/onboarding">
                Create workspace
              </Link>
            ) : null}
          </div>
        ) : null}
        {state === "ACCESS_DENIED" ? (
          <div className="operational-state error" role="alert">
            <strong>
              This Project is not available in the current workspace.
            </strong>
            <span>
              Open Projects to choose an accessible Project. Trace{" "}
              {traceId ?? "unavailable"}.
            </span>
            <Link className="button secondary" href="/projects">
              Back to Projects
            </Link>
          </div>
        ) : null}
        {state === "ERROR" ? (
          <div className="operational-state error" role="alert">
            <strong>Project could not be loaded.</strong>
            <span>Retry the page. Trace {traceId ?? "unavailable"}.</span>
          </div>
        ) : null}
        {workspace ? (
          <>
            <div hidden={activeStage === "survey"}>
              <header className="workspace-project-header">
                <div>
                  <ProjectBackLink />
                  <div className="workspace-title-row" ref={headerMenuRoot}>
                    <h1>
                      {projectDisplayName({
                        clientName: workspace.clientName,
                        name: workspace.project.name,
                      })}
                    </h1>
                    <div className="project-header-actions">
                      <div className="project-header-menu-root">
                        <button
                          className="workspace-status"
                          type="button"
                          aria-label="Project status"
                          aria-haspopup="menu"
                          aria-expanded={headerMenu === "status"}
                          onClick={() =>
                            setHeaderMenu((current) =>
                              current === "status" ? null : "status",
                            )
                          }
                        >
                          <span>
                            {projectStatus?.label ??
                              (surveyChecklistError
                                ? "Status unavailable"
                                : "Loading status…")}
                          </span>
                          <span aria-hidden="true">⌄</span>
                        </button>
                        {headerMenu === "status" ? (
                          <div
                            className="project-header-menu project-status-menu"
                            role="menu"
                            aria-label="Project status options"
                          >
                            {PROJECT_STATUS_OPTIONS.map((status) => (
                              <button
                                key={status}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setHeaderMessage(
                                    "Project status is driven by saved workflow actions; this menu does not fabricate a status change.",
                                  );
                                  setHeaderMenu(null);
                                }}
                              >
                                <span>{status}</span>
                                {status ===
                                projectStatus?.label ? (
                                  <span aria-hidden="true">✓</span>
                                ) : null}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="project-header-menu-root">
                        <button
                          className="project-header-kebab"
                          type="button"
                          aria-label="Project actions"
                          aria-haspopup="menu"
                          aria-expanded={headerMenu === "actions"}
                          onClick={() =>
                            setHeaderMenu((current) =>
                              current === "actions" ? null : "actions",
                            )
                          }
                        >
                          <span aria-hidden="true">⋮</span>
                        </button>
                        {headerMenu === "actions" ? (
                          <div
                            className="project-header-menu project-actions-menu"
                            role="menu"
                            aria-label="Project actions"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setHeaderMenu(null);
                                window.scrollTo({
                                  top: 0,
                                  behavior: window.matchMedia(
                                    "(prefers-reduced-motion: reduce)",
                                  ).matches
                                    ? "auto"
                                    : "smooth",
                                });
                              }}
                            >
                              <ProjectHeaderMenuIcon name="open" />
                              <span>Open Project</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={openProjectAdministration}
                            >
                              <ProjectHeaderMenuIcon name="edit" />
                              <span>Edit Project</span>
                            </button>
                            <span className="project-header-menu-divider" />
                            <button
                              className="danger"
                              type="button"
                              role="menuitem"
                              aria-disabled="true"
                              onClick={() => {
                                setHeaderMessage(
                                  "Delete Project is unavailable because no reviewed destructive command is connected.",
                                );
                                setHeaderMenu(null);
                              }}
                            >
                              <ProjectHeaderMenuIcon name="delete" />
                              <span>Delete Project</span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <p>{workspace.address || workspace.clientName}</p>
                  {headerMessage ? (
                    <p className="project-header-message" role="status">
                      {headerMessage}
                    </p>
                  ) : null}
                </div>
              </header>
              <nav
                className="project-stage-nav"
                aria-label="Project stages"
                onKeyDown={(event) => {
                  if (
                    event.key === "Escape" &&
                    document.activeElement instanceof HTMLElement
                  )
                    document.activeElement.blur();
                }}
              >
                {stages.map((stage, index) => (
                  <div
                    className="project-stage-item"
                    data-stage-menu-root
                    key={stage.key}
                  >
                    <button
                      type="button"
                      className={`${activeStage === stage.key ? "active " : ""}stage-${stage.status.toLocaleLowerCase("en-US")}`}
                      aria-current={
                        activeStage === stage.key ? "step" : undefined
                      }
                      onClick={(event) =>
                        jumpToOverviewSection(stage.key, event.detail > 0)
                      }
                    >
                      <span className="project-stage-circle">
                        {stage.status === "COMPLETE" || stage.key === "details"
                          ? "✓"
                          : index + 1}
                      </span>
                      <span className="project-stage-copy">
                        <strong>
                          <span>
                            {stage.key === "details"
                              ? "Project Details"
                              : stage.key === "survey"
                                ? "Site Survey"
                                : stage.key === "mockups"
                                  ? "Sign Mockups"
                                  : stage.label}
                          </span>
                          {stage.key !== "handoff" ? (
                            <span
                              className="project-stage-chevron"
                              aria-hidden="true"
                            >
                              ⌄
                            </span>
                          ) : null}
                        </strong>
                        <small>
                          {stage.key === "details"
                            ? overviewSummary.details
                            : stage.key === "survey"
                              ? overviewSummary.survey
                              : stage.key === "mockups"
                                ? overviewSummary.mockups
                                : stage.key === "proposal"
                                  ? overviewSummary.proposal
                                  : stage.status === "COMPLETE"
                                    ? "Complete"
                                    : "Available"}
                        </small>
                      </span>
                    </button>
                    {stage.key !== "handoff" ? (
                      <ProjectStageMenu
                        stage={stage.key}
                        signs={visibleSigns.filter((sign) =>
                          workspace.signs.some((saved) => saved.id === sign.id),
                        )}
                        surveyComplete={surveyComplete}
                        onChoose={selectStage}
                        onNewMockup={(signId) =>
                          router.push(
                            `/projects/${encodeURIComponent(projectId)}/mockups/new?signId=${encodeURIComponent(signId)}`,
                          )
                        }
                      />
                    ) : null}
                    {index < stages.length - 1 ? (
                      <span
                        className={`project-stage-connector ${stage.status === "COMPLETE" || stage.key === "details" ? "complete" : ""}`}
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                ))}
              </nav>
              <details className="project-stage-mobile">
                <summary>
                  <span>Current view</span>
                  <strong>
                    {stages.find((stage) => stage.key === activeStage)?.label}
                  </strong>
                </summary>
                <div role="navigation" aria-label="Project stages">
                  {stages.map((stage) => (
                    <button
                      key={stage.key}
                      type="button"
                      aria-current={
                        activeStage === stage.key ? "step" : undefined
                      }
                      onClick={(event) =>
                        jumpToOverviewSection(stage.key, event.detail > 0)
                      }
                    >
                      <span>
                        <strong>{stage.label}</strong>
                        <small>{stage.status.toLocaleLowerCase("en-US")}</small>
                      </span>
                      <span aria-hidden="true">→</span>
                    </button>
                  ))}
                </div>
              </details>
            </div>

            <StageContent
              key={workspace.project.id}
              stage={activeStage}
              workspace={workspace}
              activeMapId={activeMapId}
              onMapChange={setActiveMapId}
              canChangeOpportunityLinks={!preview}
              linkState={linkState}
              linkError={linkError}
              onOpportunityLinkChange={changeOpportunityLink}
              draft={visibleStageDraft}
              onDraftAction={(action) => void applyStageAction(action)}
              workflowState={workflowState}
              workflowError={workflowError}
              onStageChange={selectStage}
              onProjectRefresh={() => setRefreshKey((value) => value + 1)}
              onSignAppearanceChange={handleSignAppearanceChange}
              onMockupWorkspaceChange={handleMockupWorkspaceChange}
              mockupWorkspace={mockupWorkspace}
              projectStatusLabel={projectStatus?.label ?? "Loading status…"}
              currentSurveyEvidence={currentSurveyEvidence}
              surveyCard={surveyCard}
              surveyChecklistError={surveyChecklistError}
            />

            <div hidden={activeStage === "survey"}>
              <section
                className="recent-changes"
                aria-labelledby="recent-changes-title"
              >
                <div>
                  <h2 id="recent-changes-title">Recent changes</h2>
                  <p>Project activity stays inline with the work.</p>
                </div>
                {workspace.stageEvents.length ? (
                  <ol>
                    {[...workspace.stageEvents]
                      .reverse()
                      .map((event, index) => (
                        <li key={`${event.milestone}-${index}`}>
                          <span className="activity-dot" />
                          <div>
                            <strong>{formatMilestone(event.milestone)}</strong>
                            <small>Persisted workflow checkpoint</small>
                          </div>
                        </li>
                      ))}
                  </ol>
                ) : (
                  <p className="read-only-note">
                    No persisted workflow activity yet.
                  </p>
                )}
              </section>
            </div>
          </>
        ) : null}
      </main>
    </ApplicationShell>
  );
}

function ProjectStageMenu({
  stage,
  signs,
  surveyComplete,
  onChoose,
  onNewMockup,
}: Readonly<{
  stage: Exclude<ProjectStageKey, "handoff">;
  signs: readonly SignAppearance[];
  surveyComplete: boolean;
  onChoose: (stage: ProjectStageKey) => void;
  onNewMockup: (signId: string) => void;
}>) {
  const menuClassName = `project-stage-menu stage-menu-${stage}`;
  const choose = () => onChoose(stage);

  if (stage === "details") {
    return (
      <div className={menuClassName}>
        <div
          className="project-stage-menu-surface"
          id="project-stage-menu-details"
          role="menu"
          aria-label="Project Details actions"
        >
          <StageMenuButton icon="edit" onClick={choose}>
            Edit project details
          </StageMenuButton>
          <StageMenuButton icon="pin" onClick={choose}>
            Plan sign locations
          </StageMenuButton>
        </div>
      </div>
    );
  }

  if (stage === "survey") {
    return (
      <div className={menuClassName}>
        <div
          className="project-stage-menu-surface"
          id="project-stage-menu-survey"
          role="menu"
          aria-label="Site Survey actions"
        >
          <StageMenuButton
            icon={surveyComplete ? "eye" : "camera"}
            onClick={choose}
          >
            {surveyComplete ? "View Survey Results" : "Continue Survey"}
          </StageMenuButton>
          <StageMenuButton
            icon={surveyComplete ? "camera" : "eye"}
            onClick={choose}
          >
            {surveyComplete ? "Edit Survey" : "Review Draft"}
          </StageMenuButton>
          <StageMenuButton icon="clipboard" onClick={choose}>
            Edit Survey Checklist
          </StageMenuButton>
        </div>
      </div>
    );
  }

  if (stage === "mockups") {
    return (
      <div className={menuClassName}>
        <div
          className="project-stage-menu-surface"
          id="project-stage-menu-mockups"
          role="menu"
          aria-label="Sign Mockups actions"
        >
          {signs.map((sign) => (
            <button
              className="project-stage-menu-item mockup-action"
              key={sign.id}
              data-sign-id={sign.id}
              aria-label={`New mockup for ${sign.name}`}
              onClick={() => onNewMockup(sign.id)}
              role="menuitem"
              type="button"
            >
              <span>
                <SignPinIcon
                  className="sign-pin-inline"
                  color={sign.color}
                  shape={sign.shape}
                  border={sign.border}
                  label={sign.pinLabel}
                />
                <span>New mockup</span>
              </span>
              <StageMenuIcon name="wand" />
            </button>
          ))}
          <span className="project-stage-menu-divider" />
          <StageMenuButton icon="eye" onClick={choose}>
            View mockups
          </StageMenuButton>
        </div>
      </div>
    );
  }

  return (
    <div className={menuClassName}>
      <div
        className="project-stage-menu-surface"
        id="project-stage-menu-proposal"
        role="menu"
        aria-label="Proposal actions"
      >
        <StageMenuButton icon="file" onClick={choose}>
          Open Proposal
        </StageMenuButton>
      </div>
    </div>
  );
}

function StageMenuButton({
  children,
  icon,
  onClick,
}: Readonly<{
  children: string;
  icon: StageMenuIconName;
  onClick: () => void;
}>) {
  return (
    <button
      className="project-stage-menu-item"
      onClick={onClick}
      role="menuitem"
      type="button"
    >
      <StageMenuIcon name={icon} />
      <span>{children}</span>
    </button>
  );
}

type StageMenuIconName =
  | "edit"
  | "pin"
  | "eye"
  | "camera"
  | "clipboard"
  | "wand"
  | "file";

function StageMenuIcon({ name }: Readonly<{ name: StageMenuIconName }>) {
  const paths: Record<StageMenuIconName, React.ReactNode> = {
    edit: (
      <>
        <path d="m4 16 1-4 8.5-8.5a1.8 1.8 0 0 1 2.5 2.5L7.5 14.5 4 16Z" />
        <path d="m12.5 4.5 3 3" />
      </>
    ),
    pin: (
      <>
        <path d="M10 17s5-4.6 5-9a5 5 0 0 0-10 0c0 4.4 5 9 5 9Z" />
        <circle cx="10" cy="8" r="1.7" />
      </>
    ),
    eye: (
      <>
        <path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5Z" />
        <circle cx="10" cy="10" r="2.2" />
      </>
    ),
    camera: (
      <>
        <path d="M3 7h3l1.2-2h5.6L14 7h3v9H3V7Z" />
        <circle cx="10" cy="11.5" r="2.6" />
      </>
    ),
    clipboard: (
      <>
        <rect x="4" y="4" width="12" height="14" rx="2" />
        <path d="M7 4.5V3h6v1.5M7 9h6M7 13h6" />
      </>
    ),
    wand: (
      <>
        <path d="m5 16 9-9M11.5 4.5 13 3l1.5 1.5L16 6l-1.5 1.5M4 5h2M5 4v2M14 13h2M15 12v2" />
      </>
    ),
    file: (
      <>
        <path d="M5 2.5h7l3 3V17.5H5v-15Z" />
        <path d="M12 2.5v3h3M8 10h4M8 13h4" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      className="project-stage-menu-icon"
      fill="none"
      viewBox="0 0 20 20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    >
      {paths[name]}
    </svg>
  );
}

function StageContent(props: React.ComponentProps<typeof StagePanelContent>) {
  return (
    <>
      {/* Keep pending map commands and draft intent alive across workflow views. */}
      <div hidden={props.stage !== "details"}>
        <StagePanelContent {...props} stage="details" />
      </div>
      {props.stage !== "details" ? <StagePanelContent {...props} /> : null}
    </>
  );
}

function StagePanelContent({
  stage,
  workspace,
  activeMapId,
  onMapChange,
  canChangeOpportunityLinks,
  linkState,
  linkError,
  onOpportunityLinkChange,
  draft,
  onDraftAction,
  workflowState,
  workflowError,
  onStageChange,
  onProjectRefresh,
  onSignAppearanceChange,
  onMockupWorkspaceChange,
  mockupWorkspace,
  projectStatusLabel,
  currentSurveyEvidence,
  surveyCard,
  surveyChecklistError,
}: Readonly<{
  stage: ProjectStageKey;
  workspace: WorkspaceScreenData;
  activeMapId: string;
  onMapChange: (mapId: string) => void;
  canChangeOpportunityLinks: boolean;
  linkState: "IDLE" | "SAVING" | "ERROR";
  linkError: string | null;
  onOpportunityLinkChange: (
    action: "LINK" | "UNLINK",
    opportunityId: string,
  ) => void;
  draft: ProjectStageDraft;
  onDraftAction: (action: ProjectDraftAction) => void;
  workflowState: "IDLE" | "SAVING" | "ERROR";
  workflowError: string | null;
  onStageChange: (stage: ProjectStageKey) => void;
  onProjectRefresh: () => void;
  onSignAppearanceChange: (signs: readonly SignAppearance[]) => void;
  onMockupWorkspaceChange: (workspace: MockupWorkspace | null) => void;
  mockupWorkspace: MockupWorkspace | null;
  projectStatusLabel: string;
  currentSurveyEvidence: CurrentSurveyOverviewEvidence;
  surveyCard: ProjectSurveyCardState | null;
  surveyChecklistError: string | null;
}>) {
  if (stage === "details") {
    return (
      <>
        <ProjectOverview
          workspace={workspace}
          draft={draft}
          mockupWorkspace={mockupWorkspace}
          activeMapId={activeMapId}
          onMapChange={onMapChange}
          onStageChange={onStageChange}
          onProjectRefresh={onProjectRefresh}
          onSignAppearanceChange={onSignAppearanceChange}
          surveyCard={surveyCard}
          surveyChecklistError={surveyChecklistError}
        />
        <details
          className="project-overview-administration"
          id="project-administration"
        >
          <summary>Project administration</summary>
          <section className="workspace-detail-grid">
            <div className="workspace-detail-column">
              <ProjectSignManager
                workspace={workspace}
                canChange={canChangeOpportunityLinks}
                onSaved={onProjectRefresh}
              />
              <OpportunityAttribution
                workspace={workspace}
                canChange={canChangeOpportunityLinks}
                state={linkState}
                error={linkError}
                onChange={onOpportunityLinkChange}
              />
              <article className="project-card">
                <div className="project-card-heading">
                  <div>
                    <h2>Contacts</h2>
                    <p>Primary and additional contacts.</p>
                  </div>
                </div>
                {workspace.contacts.map((contact) => (
                  <div
                    key={`${contact.name}-${contact.email}`}
                    className="contact-summary"
                  >
                    <span className="avatar">{contact.name.charAt(0)}</span>
                    <span>
                      <strong>{contact.name}</strong>
                      <small>
                        {contact.role} · {contact.email}
                      </small>
                    </span>
                  </div>
                ))}
              </article>
            </div>
          </section>
        </details>
      </>
    );
  }

  if (stage === "handoff") {
    return (
      <section className="stage-result-panel">
        <div>
          <span className="eyebrow-row">
            <span className="eyebrow-dot" /> Persisted Project artifacts
          </span>
          <h2>Production handoff</h2>
          <p>
            The executed agreement, selected concept, frozen pricing, maps and
            Sign placements are released as one production package.
          </p>
        </div>
        <div className="artifact-list">
          <span>Executed agreement</span>
          <span>
            {draft.mockup.selectedConcept || "Selected concept missing"}
          </span>
          <span>
            {draft.proposal.priceCents
              ? `$${(draft.proposal.priceCents / 100).toFixed(2)} frozen price`
              : "Frozen pricing missing"}
          </span>
          <span>Project maps and Sign placements</span>
        </div>
        <button
          className="button primary"
          type="button"
          disabled={
            !draft.handoff.ready ||
            draft.handoff.released ||
            workflowState === "SAVING"
          }
          onClick={() => onDraftAction({ type: "RELEASE_HANDOFF" })}
        >
          {draft.handoff.released
            ? "Handoff released"
            : workflowState === "SAVING"
              ? "Releasing…"
              : "Release handoff"}
        </button>
        {workflowError ? (
          <p className="form-message error" role="alert">
            {workflowError}
          </p>
        ) : null}
      </section>
    );
  }

  if (stage === "survey") {
    return (
      <ProjectMockupWorkspace
        projectId={workspace.project.id}
        projectName={projectDisplayName({
          clientName: workspace.clientName,
          name: workspace.project.name,
        })}
        projectStatusLabel={projectStatusLabel}
        address={workspace.address}
        signs={workspace.signs}
        expectedProjectVersion={workspace.project.version}
        mode="survey"
        draft={draft}
        workflowState={workflowState}
        workflowError={workflowError}
        onDraftAction={onDraftAction}
        onStageChange={onStageChange}
        onProjectRefresh={onProjectRefresh}
        onWorkspaceChange={onMockupWorkspaceChange}
        currentSurveyEvidence={currentSurveyEvidence}
      />
    );
  }

  if (stage === "mockups") {
    return (
      <ProjectMockupWorkspace
        projectId={workspace.project.id}
        expectedProjectVersion={workspace.project.version}
        mode="mockups"
        draft={draft}
        workflowState={workflowState}
        workflowError={workflowError}
        onDraftAction={onDraftAction}
        onStageChange={onStageChange}
        onProjectRefresh={onProjectRefresh}
        onWorkspaceChange={onMockupWorkspaceChange}
        currentSurveyEvidence={currentSurveyEvidence}
      />
    );
  }

  if (stage === "proposal") {
    return (
      <ProposalStage
        draft={draft}
        onAction={onDraftAction}
        onStageChange={onStageChange}
        workflowState={workflowState}
        workflowError={workflowError}
      />
    );
  }

  return null;
}

function ProjectSignManager({
  workspace,
  canChange,
  onSaved,
}: Readonly<{
  workspace: WorkspaceScreenData;
  canChange: boolean;
  onSaved: () => void;
}>) {
  return (
    <article className="project-card project-sign-manager">
      <div className="project-card-heading">
        <div>
          <h2>Signs</h2>
          <p>Each site photo, Artwork and Mockup belongs to a real Sign.</p>
        </div>
        <span className="stage-chip">{workspace.signs.length}</span>
      </div>
      {workspace.signs.length ? (
        <ul className="project-sign-list">
          {workspace.signs.map((sign) => (
            <li key={sign.id}>
              <span className="map-pin with-border">
                {sign.name.slice(0, 1).toUpperCase()}
              </span>
              <strong>{sign.name}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p className="read-only-note">
          No Sign has been added yet. Add the first real Sign to unlock Survey
          uploads.
        </p>
      )}
      {canChange ? (
        <ProjectSignForm
          projectId={workspace.project.id}
          expectedVersion={workspace.project.version}
          onSaved={onSaved}
        />
      ) : null}
    </article>
  );
}

type StageActionProps = Readonly<{
  draft: ProjectStageDraft;
  onAction: (action: ProjectDraftAction) => void;
  onStageChange: (stage: ProjectStageKey) => void;
  workflowState: "IDLE" | "SAVING" | "ERROR";
  workflowError: string | null;
}>;

function ProposalStage({
  draft,
  onAction,
  onStageChange,
  workflowState,
  workflowError,
}: StageActionProps) {
  if (!draft.proposal.ready && !draft.proposal.published)
    return (
      <section className="stage-result-panel">
        <div>
          <h2>Proposal</h2>
          <p>
            Select a persisted Mockup concept before freezing a price and
            publishing a proposal.
          </p>
        </div>
        <button
          className="button secondary"
          type="button"
          onClick={() => onStageChange("mockups")}
        >
          Open Mockups requirement
        </button>
      </section>
    );
  return (
    <section className="stage-result-panel">
      <div>
        <span className="eyebrow-row">
          <span className="eyebrow-dot" /> Persisted Project artifact
        </span>
        <h2>Proposal</h2>
        <p>
          Freeze the exact price and publish the proposal. Seller and client
          signatures are collected by the signature ceremony; this screen never
          fabricates them.
        </p>
      </div>
      {draft.proposal.published ? (
        <div className="artifact-list">
          <span>
            {draft.proposal.priceCents
              ? `$${(draft.proposal.priceCents / 100).toFixed(2)} frozen price`
              : "Frozen price unavailable"}
          </span>
          <span>
            {draft.proposal.executed
              ? "Seller and client signatures verified"
              : "Awaiting verified seller and client signatures"}
          </span>
        </div>
      ) : (
        <form
          className="stage-work-form"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const dollars = Number(data.get("price"));
            onAction({
              type: "PUBLISH_PROPOSAL",
              priceCents: Number.isFinite(dollars)
                ? Math.round(dollars * 100)
                : 0,
              published: true,
            });
          }}
        >
          <label>
            Frozen price (USD)
            <input name="price" required min="0.01" step="0.01" type="number" />
          </label>
          <div className="stage-form-actions">
            <button
              className="button primary"
              type="submit"
              disabled={workflowState === "SAVING"}
            >
              {workflowState === "SAVING"
                ? "Publishing…"
                : "Freeze price & publish"}
            </button>
          </div>
        </form>
      )}
      {workflowError ? (
        <p className="form-message error" role="alert">
          {workflowError}
        </p>
      ) : null}
    </section>
  );
}

function OpportunityAttribution({
  workspace,
  canChange,
  state,
  error,
  onChange,
}: Readonly<{
  workspace: WorkspaceScreenData;
  canChange: boolean;
  state: "IDLE" | "SAVING" | "ERROR";
  error: string | null;
  onChange: (action: "LINK" | "UNLINK", opportunityId: string) => void;
}>) {
  const [opportunityId, setOpportunityId] = useState("");
  const origin = workspace.opportunityLinks.find(
    (link) => link.role === "ORIGIN",
  );
  const related = workspace.opportunityLinks.filter(
    (link) => link.role === "RELATED",
  );
  return (
    <article className="project-card opportunity-attribution">
      <div className="project-card-heading">
        <div>
          <h2>Opportunity attribution</h2>
          <p>Attribution only; it never changes Project capabilities.</p>
        </div>
      </div>
      <dl className="detail-definition-list">
        <div>
          <dt>Created from</dt>
          <dd>
            {origin
              ? `${origin.businessName} · ${origin.opportunityId}`
              : workspace.project.origin
                  .replaceAll("_", " ")
                  .toLocaleLowerCase("en-US")}
          </dd>
        </div>
        {related.map((link) => (
          <div key={link.id}>
            <dt>Related</dt>
            <dd className="opportunity-link-row">
              <span>
                {link.businessName} · {link.opportunityId}
              </span>
              {canChange ? (
                <button
                  className="text-button"
                  type="button"
                  disabled={state === "SAVING"}
                  onClick={() => onChange("UNLINK", link.opportunityId)}
                >
                  Unlink
                </button>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
      {canChange ? (
        <form
          className="opportunity-link-form"
          onSubmit={(event) => {
            event.preventDefault();
            const nextId = opportunityId.trim();
            if (!nextId) return;
            onChange("LINK", nextId);
            setOpportunityId("");
          }}
        >
          <label>
            <span>Confirmed Opportunity ID</span>
            <input
              value={opportunityId}
              onChange={(event) => setOpportunityId(event.target.value)}
              placeholder="Enter Opportunity ID"
            />
          </label>
          <button
            className="button secondary"
            type="submit"
            disabled={state === "SAVING" || !opportunityId.trim()}
          >
            {state === "SAVING" ? "Saving…" : "Link"}
          </button>
        </form>
      ) : (
        <p className="read-only-note">Preview is read only.</p>
      )}
      {error ? (
        <p className="inline-error" role="alert">
          {error}
        </p>
      ) : null}
    </article>
  );
}

function workspaceFromApi(value: unknown): WorkspaceScreenData {
  const workspace = value as Record<string, unknown>;
  const project = workspace.project as Record<string, unknown>;
  const sites = (workspace.sites as readonly Record<string, unknown>[]) ?? [];
  const location = sites[0] ?? {};
  const maps = (
    (workspace.maps as readonly Record<string, unknown>[]) ?? []
  ).map((map) => ({
    id: String(map.id),
    label: String(map.label),
    type: String(map.map_type ?? map.type),
    assetHash: typeof map.asset_hash === "string" ? map.asset_hash : null,
  }));
  const signs = (
    (workspace.signs as readonly Record<string, unknown>[]) ?? []
  ).map((sign) => ({
    id: String(sign.id),
    name: String(sign.name),
    color:
      typeof sign.color === "string" && /^#[0-9A-F]{6}$/i.test(sign.color)
        ? sign.color.toUpperCase()
        : "#DC2626",
    shape: projectSignShape(sign.pin_shape),
    border:
      typeof sign.border === "boolean"
        ? sign.border
        : typeof sign.show_border === "boolean"
          ? sign.show_border
          : true,
    pinLabel:
      typeof sign.pin_label === "string" && sign.pin_label.trim()
        ? sign.pin_label.trim()
        : "S1",
    placements: (
      (sign.placements as readonly Record<string, unknown>[]) ?? []
    ).map((placement) => ({
      mapId: String(placement.map_id),
      x: Number(placement.x),
      y: Number(placement.y),
    })),
  }));
  return {
    project: {
      id: String(project.id),
      name: String(project.name),
      currentMilestone:
        project.current_milestone as ProjectWorkspaceView["project"]["currentMilestone"],
      version: Number(project.version),
      origin: project.origin as ProjectWorkspaceView["project"]["origin"],
    },
    clientName:
      typeof project.client_name === "string" ? project.client_name : "",
    address: [
      location.address_line_1,
      location.city,
      location.region,
      location.postal_code,
    ]
      .filter(Boolean)
      .join(", "),
    location: {
      addressLine1: String(location.address_line_1 ?? ""),
      city: String(location.city ?? ""),
      region: String(location.region ?? ""),
      postalCode: String(location.postal_code ?? ""),
      countryCode: String(location.country_code ?? "US"),
      latitude:
        typeof location.latitude === "number" ? location.latitude : null,
      longitude:
        typeof location.longitude === "number" ? location.longitude : null,
    },
    notes: String(project.notes ?? ""),
    createdAt:
      typeof project.created_at === "string" ? project.created_at : null,
    updatedAt:
      typeof project.updated_at === "string" ? project.updated_at : null,
    maps,
    signs,
    contacts: (
      (workspace.contacts as readonly Record<string, unknown>[]) ?? []
    ).map((contact) => ({
      id: String(contact.id),
      name: String(contact.name),
      role: contact.role === "ADDITIONAL" ? "ADDITIONAL" : "PRIMARY",
      email: String(contact.email ?? ""),
      phone: String(contact.phone ?? ""),
    })),
    surveyors: (
      (workspace.surveyors as readonly Record<string, unknown>[]) ?? []
    ).map((surveyor) => ({
      id: String(surveyor.id),
      kind: surveyor.kind === "ROSTER" ? "ROSTER" : "MEMBER",
      rosterId:
        surveyor.roster_id === null || surveyor.roster_id === undefined
          ? null
          : String(surveyor.roster_id),
      userId:
        surveyor.user_id === null || surveyor.user_id === undefined
          ? null
          : String(surveyor.user_id),
      email: typeof surveyor.email === "string" ? surveyor.email : null,
      status:
        surveyor.status === "active" || surveyor.status === "disabled"
          ? surveyor.status
          : null,
      assignedAt:
        typeof surveyor.assigned_at === "string" ? surveyor.assigned_at : null,
    })),
    opportunityLinks: (
      (workspace.opportunityLinks as readonly Record<string, unknown>[]) ?? []
    ).map((link) => ({
      id: String(link.id),
      opportunityId: String(link.opportunity_id),
      businessName: String(link.business_name),
      role: link.link_role as "ORIGIN" | "RELATED",
    })),
    stageEvents: (
      (workspace.stageEvents as readonly Record<string, unknown>[]) ?? []
    ).map((event) => ({
      milestone: String(event.milestone),
      metadata: isRecord(event.metadata) ? event.metadata : {},
    })),
  };
}

function projectSignShape(
  value: unknown,
): WorkspaceScreenData["signs"][number]["shape"] {
  return value === "MONUMENT" || value === "PYLON" || value === "DIAMOND"
    ? value
    : "WALL";
}

function workflowPayload(
  action: ProjectDraftAction,
): Readonly<Record<string, unknown>> {
  if (action.type === "SAVE_SURVEY") {
    return {
      measurementReference: action.measurementReference,
      conditions: action.conditions,
    };
  }
  if (action.type === "SELECT_CONCEPT") {
    return { conceptName: action.conceptName };
  }
  if (action.type === "PUBLISH_PROPOSAL") {
    return { priceCents: action.priceCents, published: true };
  }
  return {};
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function ProjectHeaderMenuIcon({
  name,
}: Readonly<{ name: "open" | "edit" | "delete" }>) {
  const path =
    name === "open" ? (
      <>
        <path d="M13 4h7v7M20 4l-9 9" />
        <path d="M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6" />
      </>
    ) : name === "edit" ? (
      <>
        <path d="m4 20 1.3-5.2L16.6 3.5a2 2 0 0 1 2.9 2.9L8.2 17.7 4 20Z" />
        <path d="m14.8 5.3 3.9 3.9" />
      </>
    ) : (
      <>
        <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5" />
      </>
    );
  return (
    <svg
      className="project-header-menu-icon"
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
    >
      {path}
    </svg>
  );
}

function formatMilestone(value: string): string {
  return value
    .split("_")
    .map(
      (part) => `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`,
    )
    .join(" ");
}
