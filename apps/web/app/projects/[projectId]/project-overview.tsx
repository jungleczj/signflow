"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";

import type { MockupWorkspace } from "../../../src/lib/projects/mockup-read-model";
import {
  loadSurveyPhotoDetail,
  type SurveyPhotoDetailRecord,
} from "../../../src/lib/projects/survey-photo-client";
import {
  deleteProjectSign,
  ProjectSignRequestError,
  submitProjectSign,
  submitProjectSignDetails,
  submitProjectSignPlacement,
} from "../../../src/lib/projects/project-sign-client";
import {
  projectMapSurface,
  projectProposalHref,
  type ProjectStageKey,
} from "../project-ui-model";
import {
  applyOptimisticMapPlacements,
  applySignMetadataIntents,
  currentOverviewMockupCount,
  currentOverviewMockupReviewCount,
  currentMockupSignCoverage,
  currentPricingReadyConcepts,
  currentSignMockupDisplay,
  currentSurveyOverviewEvidence,
  projectOverviewSummary,
  proposalCoverPreview,
  proposalReadyMockupCount,
  projectSurveyCardWithCurrentEvidence,
  recordDraftMapPlacementChanges,
  recordSignMetadataIntent,
  reconcileOptimisticMapPlacements,
  reconcileSignMetadataIntents,
  reconcilePersistedSignIds,
  signsWithProjectEvidence,
  type OptimisticMapPlacement,
  type ProjectSurveyCardState,
  type SignMetadataIntent,
} from "./project-overview-model";
import {
  SignMapEditor,
  SignPinIcon,
  type SignAppearance,
  type DraftMap,
  type DraftSign,
  type SignDeleteCommitInput,
  type SignDeleteCommitResult,
  type SignDetailsCommitInput,
  type SignDetailsCommitResult,
  type SignPlacementCommitInput,
  type SignPlacementCommitResult,
} from "../sign-map-editor";
import type { ProjectStageDraft } from "./project-stage-drafts";
import type { WorkspaceScreenData } from "./project-workspace";
import { ProjectDetailsDialog } from "./project-details-dialog";
import { SurveyPhotoWithMeasurements } from "./survey-photo-dialog";
import type { LocalSignCodesResult } from "../../../src/lib/sign-codes";
import {
  DEFAULT_PROPOSAL_EDITOR_DRAFT,
  proposalConceptsFromWorkspace,
  type ProposalEditorDraft,
} from "./proposal/proposal-editor-model";
import { readProposalPreferenceColors } from "./mockups/new/proposal-preference-colors";
import { useFaceColoredLogo } from "./proposal/use-transparent-logo";

type ProjectDetailsDisplay = Readonly<{
  address: string;
  contactName: string;
  contactEmail: string;
  contactRole: string;
  surveyors: string;
  notes: string;
}>;

export function ProjectOverview({
  workspace,
  draft,
  mockupWorkspace,
  activeMapId,
  onMapChange,
  onStageChange,
  onProjectRefresh,
  onSignAppearanceChange,
  surveyCard,
  surveyChecklistError,
}: Readonly<{
  workspace: WorkspaceScreenData;
  draft: ProjectStageDraft;
  mockupWorkspace: MockupWorkspace | null;
  activeMapId: string;
  onMapChange: (mapId: string) => void;
  onStageChange: (stage: ProjectStageKey) => void;
  onProjectRefresh: () => void;
  onSignAppearanceChange: (signs: readonly SignAppearance[]) => void;
  surveyCard: ProjectSurveyCardState | null;
  surveyChecklistError: string | null;
}>) {
  const router = useRouter();
  const [codes, setCodes] = useState<LocalSignCodesResult | null>(null);
  const [codeMessage, setCodeMessage] = useState(
    "Loading sign code references…",
  );
  const [codesLoading, setCodesLoading] = useState(false);
  const [codesRefresh, setCodesRefresh] = useState(0);
  const manualCodesRefreshRef = useRef<number | null>(null);
  const [addressCopied, setAddressCopied] = useState(false);
  const [surveyPhotoDetails, setSurveyPhotoDetails] = useState<Readonly<{
    projectId: string;
    byRootId: Readonly<Record<string, SurveyPhotoDetailRecord | null>>;
  }> | null>(null);
  const signExpectedVersionRef = useRef(workspace.project.version);
  const persistedSignIdsRef = useRef(
    new Set(workspace.signs.map((sign) => sign.id)),
  );
  const createdSignIdsRef = useRef(new Map<string, string>());
  const pendingCreatedSignsRef = useRef(new Map<string, DraftSign>());
  const pendingDeletedSignIdsRef = useRef<ReadonlySet<string>>(new Set());
  const signCommandQueueRef = useRef<Promise<void>>(Promise.resolve());
  const optimisticPlacementsRef = useRef<readonly OptimisticMapPlacement[]>([]);
  const signMetadataIntentsRef = useRef<readonly SignMetadataIntent[]>([]);
  const [mapEditorSigns, setMapEditorSigns] = useState<readonly DraftSign[]>(
    () => workspaceSignsToDraftSigns(workspace.signs),
  );
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [coverDateLabel, setCoverDateLabel] = useState("");
  const [coverLogoUrl, setCoverLogoUrl] = useState<string | null>(null);
  const [coverLogoFaceColor, setCoverLogoFaceColor] = useState<string | null>(
    null,
  );
  const coverLogoResolved = useFaceColoredLogo(
    coverLogoUrl,
    coverLogoFaceColor,
  );
  const [coverShowLogo, setCoverShowLogo] = useState(true);
  const [coverAccentColor, setCoverAccentColor] = useState(
    DEFAULT_PROPOSAL_EDITOR_DRAFT.accentColor,
  );
  const [coverPageLabel, setCoverPageLabel] = useState("Page 1 of 7");
  useEffect(() => {
    setCoverDateLabel(new Date().toLocaleDateString("en-US"));
  }, []);
  // The overview thumbnail must mirror the cover rendered by the Proposal
  // editor, including the seller's saved accent colour, logo choice and page
  // count. Those preferences live in the editor's localStorage draft.
  useEffect(() => {
    const projectId = String(workspace.project.id);
    let logoChoice = DEFAULT_PROPOSAL_EDITOR_DRAFT.companyLogoChoice;
    let includeMaps = DEFAULT_PROPOSAL_EDITOR_DRAFT.includeMaps;
    let includePricing = DEFAULT_PROPOSAL_EDITOR_DRAFT.pricing.include;
    let accentColor = DEFAULT_PROPOSAL_EDITOR_DRAFT.accentColor;
    try {
      const storedAccent = window.localStorage.getItem(
        `signflow:proposal-editor-accent:${projectId}`,
      );
      if (storedAccent && /^#[0-9a-fA-F]{6}$/.test(storedAccent)) {
        accentColor = storedAccent;
      }
      const prefix = `signflow:proposal-editor:${projectId}:`;
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const parsed = JSON.parse(
          window.localStorage.getItem(key) ?? "{}",
        ) as Partial<ProposalEditorDraft>;
        if (parsed.companyLogoChoice) logoChoice = parsed.companyLogoChoice;
        if (typeof parsed.includeMaps === "boolean") {
          includeMaps = parsed.includeMaps;
        }
        if (typeof parsed.pricing?.include === "boolean") {
          includePricing = parsed.pricing.include;
        }
        if (
          parsed.accentColor &&
          /^#[0-9a-fA-F]{6}$/.test(parsed.accentColor)
        ) {
          accentColor = parsed.accentColor;
        }
        break;
      }
    } catch {
      // Ignore unavailable or malformed local preferences.
    }
    const concepts = proposalConceptsFromWorkspace(mockupWorkspace, projectId);
    const logoConcept = logoChoice === "secondary" ? concepts[1] : concepts[0];
    // Mirror the Proposal cover: use the uploaded artwork (not the day
    // mockup photo) and recolor it only when the face is a custom colour.
    // "From artwork" leaves the artwork's own colour untouched.
    const logoFaceColor = logoConcept
      ? /^#[0-9a-f]{6}$/i.test(logoConcept.faceColor)
        ? logoConcept.faceColor
        : readProposalPreferenceColors({
            projectId,
            signId: logoConcept.signId,
            photoId: logoConcept.photoId,
          }).face
      : null;
    setCoverLogoUrl(
      logoChoice === "none" ? null : (logoConcept?.artworkUrl ?? null),
    );
    setCoverLogoFaceColor(logoFaceColor);
    setCoverShowLogo(logoChoice !== "none" && Boolean(logoConcept));
    setCoverAccentColor(accentColor);
    const totalPages = 6 + (includeMaps ? 1 : 0) + (includePricing ? 1 : 0);
    setCoverPageLabel(`Page 1 of ${totalPages}`);
  }, [mockupWorkspace, workspace.project.id]);
  const allPhotos = useMemo(
    () => mockupWorkspace?.signs.flatMap((sign) => sign.photos) ?? [],
    [mockupWorkspace],
  );
  const currentSurveyEvidence = useMemo(
    () =>
      currentSurveyOverviewEvidence(
        mapEditorSigns,
        mockupWorkspace?.signs ?? [],
        surveyPhotoDetails?.projectId === workspace.project.id
          ? surveyPhotoDetails.byRootId
          : {},
      ),
    [mapEditorSigns, mockupWorkspace, surveyPhotoDetails, workspace.project.id],
  );
  const visiblePhotos = currentSurveyEvidence.photos;
  const currentSurveyCard =
    surveyCard && mockupWorkspace
      ? projectSurveyCardWithCurrentEvidence(
          surveyCard,
          currentSurveyEvidence,
          mapEditorSigns.length,
          draft.survey.saved,
        )
      : surveyCard;
  const usedSignIds = useMemo(() => {
    const ids = new Set(signsWithProjectEvidence(mockupWorkspace?.signs ?? []));
    if (draft.survey.saved) mapEditorSigns.forEach((sign) => ids.add(sign.id));
    return ids;
  }, [draft.survey.saved, mapEditorSigns, mockupWorkspace]);
  const renderedConceptCount = currentOverviewMockupCount(
    mockupWorkspace?.signs ?? [],
    currentSurveyEvidence,
  );
  const pricingReadyConceptCount =
    mockupWorkspace?.signs.reduce(
      (count, sign) =>
        count + currentPricingReadyConcepts(sign, currentSurveyEvidence).length,
      0,
    ) ?? 0;
  const readyProposalCount = proposalReadyMockupCount({
    pricingReadyConceptCount,
    proposalPublished: draft.proposal.published,
  });
  const coverPreview = proposalCoverPreview({
    clientName: workspace.clientName,
    projectName: String(workspace.project.name ?? ""),
    address: workspace.address,
    dateLabel: coverDateLabel,
    logoUrl: coverLogoUrl,
    showLogo: coverShowLogo,
    accentColor: coverAccentColor,
    pageLabel: coverPageLabel,
  });
  const mockupSignCoverage = currentMockupSignCoverage(
    mapEditorSigns,
    mockupWorkspace?.signs ?? [],
    currentSurveyEvidence,
  );
  const summary = projectOverviewSummary({
    signCount: mapEditorSigns.length,
    surveyorCount: workspace.surveyors.length,
    surveySaved: draft.survey.saved,
    surveyComplete: currentSurveyCard?.complete ?? false,
    surveyPhotoCount: visiblePhotos.length,
    selectedConcept: draft.mockup.selectedConcept,
    renderedConceptCount,
    reviewConceptCount: currentOverviewMockupReviewCount(
      mockupWorkspace?.signs ?? [],
      currentSurveyEvidence,
    ),
    pricingReadyConceptCount,
    mockupSignCoverage,
    proposalPublished: draft.proposal.published,
    agreementExecuted: draft.proposal.executed,
  });
  const mapEditorMaps = useMemo(
    () => workspaceMapsToDraftMaps(workspace),
    [workspace],
  );
  const displayedDetails = projectDetailsFromWorkspace(workspace);
  const mockupItems = mapEditorSigns.map((sign) => {
    const mockupSign = mockupWorkspace?.signs.find(
      (item) => item.id === sign.id,
    );
    const display = mockupSign
      ? currentSignMockupDisplay(mockupSign, currentSurveyEvidence)
      : {
          count: 0,
          previewAsset: null,
          hasNightView: false,
          latestStatus: null,
        };
    return {
      ...sign,
      persisted: persistedSignIdsRef.current.has(sign.id),
      ...display,
    };
  });

  useEffect(() => {
    onSignAppearanceChange(mapEditorSigns);
  }, [mapEditorSigns, onSignAppearanceChange]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 115_000);
    setCodesLoading(true);
    setCodes(null);
    setCodeMessage("Loading sign code references…");
    const manualRefresh = manualCodesRefreshRef.current === codesRefresh;
    manualCodesRefreshRef.current = null;
    const codeParams = new URLSearchParams({
      referenceType: "COMMERCIAL_WALL",
    });
    if (manualRefresh) codeParams.set("refresh", "1");
    const read = async (params: URLSearchParams) => {
      const response = await fetch(
        `/api/projects/${encodeURIComponent(workspace.project.id)}/local-sign-codes?${params}`,
        {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
        },
      );
      if (!response.ok) throw new Error("SIGN_CODES_ARCHIVE_UNAVAILABLE");
      return response.json() as Promise<{
        codes?: LocalSignCodesResult | null;
        availability?: string;
        onlineCheck?: string;
      }>;
    };
    void (async () => {
      let result = await read(codeParams);
      if (result.onlineCheck === "CHECKING") {
        setCodes(
          result.availability === "PUBLISHED" ||
            result.availability === "STATE_REFERENCE_FALLBACK" ||
            result.availability === "LIVE_CITY_PARSE"
            ? (result.codes ?? null)
            : null,
        );
        setCodeMessage("Fetching the latest local sign rules…");
        const statusParams = new URLSearchParams(codeParams);
        statusParams.set("status", "1");
        for (let attempt = 0; attempt < 20 && active; attempt += 1) {
          await new Promise((resolve) => window.setTimeout(resolve, 5_000));
          if (!active || controller.signal.aborted) return;
          result = await read(statusParams);
          if (
            result.codes &&
            (result.availability === "PUBLISHED" ||
              result.availability === "STATE_REFERENCE_FALLBACK" ||
              result.availability === "LIVE_CITY_PARSE")
          )
            setCodes(result.codes);
          if (result.onlineCheck !== "CHECKING") break;
        }
      }
      if (!active) return;
      if (result.onlineCheck === "CHECKING") {
        setCodeMessage("Local sign rule check is taking longer. Try Refresh.");
        return;
      }
      setCodes(
        result.availability === "PUBLISHED" ||
          result.availability === "STATE_REFERENCE_FALLBACK" ||
          result.availability === "LIVE_CITY_PARSE"
          ? (result.codes ?? null)
          : null,
      );
      setCodeMessage(
        result.onlineCheck === "PENDING_REVIEW"
          ? "Official sources found; local limits await review."
          : result.onlineCheck === "NO_SOURCE_FOUND"
            ? "No official local source was found yet. Try Refresh."
            : result.onlineCheck === "SOURCE_UNAVAILABLE" ||
                result.onlineCheck === "CHECK_UNAVAILABLE"
              ? "Latest local source check is unavailable. Try Refresh."
              : result.availability === "SIGN_LOCATION_REQUIRED"
                ? "Add one complete project site with city and state."
                : result.availability === "UNSUPPORTED_LOCATION"
                  ? "U.S. state references are unavailable for this site."
                  : result.availability === "LIVE_CITY_PARSE"
                    ? "Live official-source parse shown; confirm before use."
                    : result.availability === "PUBLISHED" ||
                        result.availability === "STATE_REFERENCE_FALLBACK"
                      ? ""
                      : "No published reference is available for this location.",
      );
    })()
      .catch(() => {
        if (active)
          setCodeMessage("Sign code archive is unavailable. Try Refresh.");
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (active) setCodesLoading(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [
    workspace.project.id,
    workspace.location.addressLine1,
    workspace.location.city,
    workspace.location.region,
    workspace.location.countryCode,
    codesRefresh,
  ]);

  useEffect(() => {
    let active = true;
    if (allPhotos.length === 0) {
      setSurveyPhotoDetails({ projectId: workspace.project.id, byRootId: {} });
      return () => {
        active = false;
      };
    }
    void Promise.all(
      allPhotos.map(async (photo) => {
        const rootPhotoId = photo.originalPhotoVersionId ?? photo.id;
        try {
          const record = await loadSurveyPhotoDetail(
            workspace.project.id,
            rootPhotoId,
          );
          return [rootPhotoId, record] as const;
        } catch {
          return null;
        }
      }),
    ).then((entries) => {
      if (!active) return;
      setSurveyPhotoDetails({
        projectId: workspace.project.id,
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
  }, [allPhotos, workspace.project.id]);

  useEffect(() => {
    signExpectedVersionRef.current = Math.max(
      signExpectedVersionRef.current,
      workspace.project.version,
    );
  }, [workspace.project.version]);

  useEffect(() => {
    const serverSignIds = new Set(workspace.signs.map((sign) => sign.id));
    const pendingDeletedSignIds = new Set(
      [...pendingDeletedSignIdsRef.current].filter((signId) =>
        serverSignIds.has(signId),
      ),
    );
    pendingDeletedSignIdsRef.current = pendingDeletedSignIds;
    const visibleSigns = workspace.signs.filter(
      (sign) => !pendingDeletedSignIds.has(sign.id),
    );
    persistedSignIdsRef.current = new Set(
      reconcilePersistedSignIds(
        persistedSignIdsRef.current,
        visibleSigns.map((sign) => sign.id),
        pendingDeletedSignIds,
      ),
    );
    for (const signId of serverSignIds)
      pendingCreatedSignsRef.current.delete(signId);
    const pending = reconcileOptimisticMapPlacements(
      optimisticPlacementsRef.current,
      visibleSigns,
    );
    optimisticPlacementsRef.current = pending;
    const serverDrafts = workspaceSignsToDraftSigns(visibleSigns);
    const metadataIntents = reconcileSignMetadataIntents(
      signMetadataIntentsRef.current,
      serverDrafts,
    );
    signMetadataIntentsRef.current = metadataIntents;
    setMapEditorSigns((current) =>
      applySignMetadataIntents(
        applyOptimisticMapPlacements(
          [
            ...serverDrafts,
            ...pendingCreatedSignsRef.current.values(),
            ...current.filter(
              (sign) =>
                !persistedSignIdsRef.current.has(sign.id) &&
                !createdSignIdsRef.current.has(sign.id) &&
                !pendingDeletedSignIds.has(sign.id),
            ),
          ],
          pending,
        ),
        metadataIntents,
      ),
    );
  }, [workspace.signs]);

  async function copyAddress() {
    if (!displayedDetails.address || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(displayedDetails.address);
      setAddressCopied(true);
    } catch {
      setAddressCopied(false);
    }
  }

  function openProjectDetailsEditor() {
    setDetailsDialogOpen(true);
  }

  function updateMapEditorSigns(next: readonly DraftSign[]) {
    for (const sign of next) {
      const before = mapEditorSigns.find((item) => item.id === sign.id);
      if (
        !before ||
        before.name !== sign.name ||
        before.color !== sign.color ||
        before.shape !== sign.shape ||
        before.border !== sign.border ||
        before.pinLabel !== sign.pinLabel
      ) {
        signMetadataIntentsRef.current = recordSignMetadataIntent(
          signMetadataIntentsRef.current,
          sign,
        );
      }
    }
    signMetadataIntentsRef.current = signMetadataIntentsRef.current.filter(
      (intent) => next.some((sign) => sign.id === intent.id),
    );
    optimisticPlacementsRef.current = recordDraftMapPlacementChanges(
      optimisticPlacementsRef.current,
      mapEditorSigns,
      next,
    );
    setMapEditorSigns(next);
  }

  function commitMapPlacement(
    input: SignPlacementCommitInput,
  ): Promise<SignPlacementCommitResult | void> {
    return enqueueSignCommand(() => persistMapPlacement(input));
  }

  function commitSignDetails(
    input: SignDetailsCommitInput,
  ): Promise<SignDetailsCommitResult | void> {
    return enqueueSignCommand(() => persistSignDetails(input));
  }

  function commitSignDelete(
    input: SignDeleteCommitInput,
  ): Promise<SignDeleteCommitResult | void> {
    return enqueueSignCommand(() => persistSignDelete(input));
  }

  function enqueueSignCommand<Result>(
    command: () => Promise<Result>,
  ): Promise<Result> {
    const commit = signCommandQueueRef.current
      .catch(() => undefined)
      .then(command);
    signCommandQueueRef.current = commit.then(
      () => undefined,
      () => undefined,
    );
    return commit;
  }

  async function persistMapPlacement(
    input: SignPlacementCommitInput,
  ): Promise<SignPlacementCommitResult> {
    const signId =
      createdSignIdsRef.current.get(input.sign.id) ?? input.sign.id;
    const persistedSign = persistedSignIdsRef.current.has(signId);
    if (!persistedSign) {
      const result = await submitProjectSign({
        projectId: workspace.project.id,
        expectedVersion: signExpectedVersionRef.current,
        name: input.sign.name,
        color: input.sign.color,
        pinShape: input.sign.shape,
        border: input.sign.border,
        pinLabel: input.sign.pinLabel,
        placement: {
          mapId: input.mapId,
          x: input.x,
          y: input.y,
        },
      });
      signExpectedVersionRef.current = result.resultingVersion;
      persistedSignIdsRef.current.add(result.signId);
      createdSignIdsRef.current.set(input.sign.id, result.signId);
      signMetadataIntentsRef.current = signMetadataIntentsRef.current.map(
        (intent) =>
          intent.id === input.sign.id
            ? { ...intent, id: result.signId }
            : intent,
      );
      pendingCreatedSignsRef.current.set(result.signId, {
        ...input.sign,
        id: result.signId,
        placements: {
          ...input.sign.placements,
          [input.mapId]: { x: input.x, y: input.y },
        },
      });
      rememberOptimisticPlacement(input, result.signId);
      setMapEditorSigns((current) =>
        current.map((sign) =>
          sign.id === input.sign.id
            ? {
                ...sign,
                id: result.signId,
                placements: {
                  ...sign.placements,
                  [input.mapId]: { x: input.x, y: input.y },
                },
              }
            : sign,
        ),
      );
      onProjectRefresh();
      return {
        signId: result.signId,
        message: `${input.sign.name} and its map position were saved.`,
      };
    }

    const placementCommand = (expectedVersion: number) =>
      submitProjectSignPlacement({
        projectId: workspace.project.id,
        signId,
        mapId: input.mapId,
        expectedVersion,
        x: input.x,
        y: input.y,
      });
    let result;
    try {
      result = await placementCommand(signExpectedVersionRef.current);
    } catch (error) {
      if (
        !(error instanceof ProjectSignRequestError) ||
        error.code !== "PROJECT_SIGN_PLACEMENT_CONFLICT"
      )
        throw error;
      const response = await fetch(
        `/api/projects/${encodeURIComponent(workspace.project.id)}`,
        {
          cache: "no-store",
          credentials: "same-origin",
        },
      );
      if (!response.ok) throw error;
      const body = (await response.json()) as {
        workspace?: { project?: { version?: number } };
      };
      const latestVersion = Number(body.workspace?.project?.version);
      if (
        !Number.isSafeInteger(latestVersion) ||
        latestVersion <= signExpectedVersionRef.current
      )
        throw error;
      signExpectedVersionRef.current = latestVersion;
      result = await placementCommand(latestVersion);
    }
    signExpectedVersionRef.current = result.resultingVersion;
    rememberOptimisticPlacement(input, signId);
    onProjectRefresh();
    return {
      message: mapPlacementUpdateMessage(input.sign.name, input.x, input.y),
    };
  }

  async function persistSignDetails(
    input: SignDetailsCommitInput,
  ): Promise<SignDetailsCommitResult> {
    const signId =
      createdSignIdsRef.current.get(input.sign.id) ?? input.sign.id;
    if (!persistedSignIdsRef.current.has(signId)) {
      return {
        message: `${input.sign.name} updated locally until it is placed.`,
      };
    }
    const result = await submitProjectSignDetails({
      projectId: workspace.project.id,
      signId,
      expectedVersion: signExpectedVersionRef.current,
      name: input.sign.name,
      color: input.sign.color,
      pinShape: input.sign.shape,
      border: input.sign.border,
      pinLabel: input.sign.pinLabel,
    });
    signExpectedVersionRef.current = result.resultingVersion;
    onProjectRefresh();
    return { message: `${input.sign.name} saved.` };
  }

  async function persistSignDelete(
    input: SignDeleteCommitInput,
  ): Promise<SignDeleteCommitResult> {
    const signId =
      createdSignIdsRef.current.get(input.sign.id) ?? input.sign.id;
    if (!persistedSignIdsRef.current.has(signId)) {
      return { message: `${input.sign.name} removed.` };
    }
    const result = await deleteProjectSign({
      projectId: workspace.project.id,
      signId,
      expectedVersion: signExpectedVersionRef.current,
    });
    signExpectedVersionRef.current = result.resultingVersion;
    persistedSignIdsRef.current.delete(signId);
    pendingCreatedSignsRef.current.delete(signId);
    signMetadataIntentsRef.current = signMetadataIntentsRef.current.filter(
      (intent) => intent.id !== signId && intent.id !== input.sign.id,
    );
    pendingDeletedSignIdsRef.current = new Set([
      ...pendingDeletedSignIdsRef.current,
      signId,
    ]);
    optimisticPlacementsRef.current = optimisticPlacementsRef.current.filter(
      (placement) =>
        placement.signId !== signId && placement.signId !== input.sign.id,
    );
    onProjectRefresh();
    return { message: `${input.sign.name} deleted.` };
  }

  function rememberOptimisticPlacement(
    input: SignPlacementCommitInput,
    signId = input.sign.id,
  ) {
    const latest = optimisticPlacementsRef.current.find(
      (placement) =>
        (placement.signId === signId || placement.signId === input.sign.id) &&
        placement.mapId === input.mapId,
    );
    optimisticPlacementsRef.current = [
      ...optimisticPlacementsRef.current.filter(
        (placement) =>
          (placement.signId !== signId && placement.signId !== input.sign.id) ||
          placement.mapId !== input.mapId,
      ),
      {
        signId,
        signName: input.sign.name,
        mapId: input.mapId,
        x: latest?.x ?? input.x,
        y: latest?.y ?? input.y,
      },
    ];
  }

  return (
    <div className="project-overview">
      <section
        className="project-overview-grid"
        id="project-details"
        aria-label="Project overview details"
      >
        <article className="project-overview-card project-overview-details">
          <div className="project-overview-card-header">
            <div>
              <div className="project-overview-title-with-action">
                <h2>Project Details</h2>
                <button
                  ref={editButtonRef}
                  className="overview-icon-button"
                  type="button"
                  aria-label="Edit project details"
                  onClick={openProjectDetailsEditor}
                >
                  <ProjectDetailIcon name="edit" />
                </button>
              </div>
              <p>
                Plan sign locations and keep project information close at hand.
              </p>
            </div>
          </div>
          <dl className="overview-definition-list">
            <div>
              <dt>Address</dt>
              <dd>
                <ProjectDetailIcon name="pin" />
                <span className="project-detail-value">
                  {displayedDetails.address || "Address not provided"}
                </span>
                {displayedDetails.address ? (
                  <button
                    className="project-detail-copy"
                    type="button"
                    aria-label={
                      addressCopied ? "Address copied" : "Copy address"
                    }
                    title={addressCopied ? "Address copied" : "Copy address"}
                    onClick={() => void copyAddress()}
                  >
                    <ProjectDetailIcon name="copy" />
                  </button>
                ) : null}
              </dd>
            </div>
            <div>
              <dt>Contact</dt>
              <dd>
                <ProjectDetailIcon name="user" />
                <span className="project-detail-value">
                  {displayedDetails.contactName ? (
                    <>
                      <strong>{displayedDetails.contactName}</strong>
                      <span>
                        {displayedDetails.contactRole}
                        {displayedDetails.contactEmail
                          ? ` · ${displayedDetails.contactEmail}`
                          : ""}
                      </span>
                    </>
                  ) : (
                    <span>No contact information added.</span>
                  )}
                </span>
              </dd>
            </div>
            <div>
              <dt>Surveyors</dt>
              <dd>
                <ProjectDetailIcon name="users" />
                <span className="project-detail-value">
                  {displayedDetails.surveyors || "No surveyors assigned."}
                </span>
              </dd>
            </div>
            <div>
              <dt>Notes</dt>
              <dd>
                <ProjectDetailIcon name="file" />
                <span className="project-detail-value">
                  {displayedDetails.notes || "No notes added."}
                </span>
              </dd>
            </div>
          </dl>
          <div className="overview-card-meta">
            <span>
              <small>Created</small>
              <span>
                <ProjectDetailIcon name="calendar" />
                {formatDate(workspace.createdAt)}
              </span>
            </span>
            <span>
              <small>Last Updated</small>
              <span>{formatDate(workspace.updatedAt)}</span>
            </span>
          </div>
        </article>

        <article className="project-overview-card project-overview-map-card shared-sign-map-card">
          <SignMapEditor
            maps={mapEditorMaps}
            signs={mapEditorSigns}
            onSignsChange={updateMapEditorSigns}
            satelliteLocation={workspace.location}
            activeMapId={activeMapId}
            onActiveMapChange={onMapChange}
            onPlacementCommit={commitMapPlacement}
            onSignDetailsCommit={commitSignDetails}
            onSignDelete={commitSignDelete}
            usedSignIds={usedSignIds}
            canDeleteSign={() =>
              !draft.proposal.published && !draft.proposal.executed
            }
            showHeader={false}
            showOverviewControls
            onAddMapRequest={() => {
              const administration = document.getElementById(
                "project-administration",
              ) as HTMLDetailsElement | null;
              if (administration) administration.open = true;
              administration?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              });
            }}
          />
        </article>
      </section>

      <section
        className="project-overview-card project-code-card"
        aria-labelledby="sign-codes-title"
      >
        <div className="project-overview-card-header">
          <div>
            <h2 id="sign-codes-title">Local Sign Codes</h2>
            <p>Quick local sign code reference</p>
          </div>
          <button
            className="button secondary compact"
            type="button"
            onClick={() => {
              manualCodesRefreshRef.current = codesRefresh + 1;
              setCodesRefresh((value) => value + 1);
            }}
            disabled={codesLoading}
          >
            Refresh
          </button>
        </div>
        <div className="project-code-message">
          <div className="project-code-summary">
            <strong>{codes?.jurisdictionText ?? "Jurisdiction review"}</strong>
            {codes ? <span>{codes.summary.applicability}</span> : null}
          </div>
          {codes ? (
            <>
              <dl className="project-code-metrics">
                {[
                  { label: "Max area", metric: codes.summary.maxArea },
                  { label: "Permit", metric: codes.summary.permit },
                  { label: "Height limit", metric: codes.summary.height },
                ].map(({ label, metric }) => (
                  <div className="project-code-metric" key={label}>
                    <dt>{label}</dt>
                    <dd>
                      <strong>{metric.value}</strong>
                      <span>{metric.condition}</span>
                    </dd>
                  </div>
                ))}
              </dl>
              {codeMessage ? (
                <div className="project-code-status" role="status">
                  {codeMessage}
                </div>
              ) : null}
            </>
          ) : (
            <div
              className="project-code-status"
              role={codesLoading ? "status" : undefined}
            >
              {codeMessage}
            </div>
          )}
        </div>
      </section>

      <section
        className="reference-project-section"
        id="site-survey"
        aria-labelledby="site-survey-title"
      >
        <h2 id="site-survey-title">Site Survey</h2>
        <div className="project-overview-card reference-survey-card">
          <div className="reference-survey-status">
            <div
              className="reference-completion-ring"
              aria-label={`Survey progress ${currentSurveyCard?.progress ?? "unavailable"}`}
            >
              {currentSurveyCard?.progress ?? "—"}
            </div>
            <div>
              <div className="reference-status-line">
                <strong>
                  {currentSurveyCard?.status ?? "Survey evidence unavailable"}
                </strong>
                <span>Project updated {formatDate(workspace.updatedAt)}</span>
              </div>
              <p>
                PM checklist and a current core Width or Height measurement
                determine Survey readiness.
              </p>
            </div>
            <span
              className={`reference-complete-pill ${currentSurveyCard?.complete ? "complete" : ""}`}
            >
              {currentSurveyCard?.complete
                ? "Complete"
                : (currentSurveyCard?.status ?? "Unavailable")}
            </span>
          </div>
          {surveyChecklistError ? (
            <p className="form-message error" role="alert">
              PM checklist unavailable: {surveyChecklistError}
            </p>
          ) : null}
          <div className="reference-survey-pills">
            <span>PM {currentSurveyCard?.projectProgress ?? "—"}</span>
            <span>Signs {currentSurveyCard?.signProgress ?? "—"}</span>
            <span>
              {currentSurveyCard
                ? `${currentSurveyCard.photoCount} photo${currentSurveyCard.photoCount === 1 ? "" : "s"}`
                : "Photos —"}
            </span>
            <span>
              {renderedConceptCount} mockup
              {renderedConceptCount === 1 ? "" : "s"}
            </span>
          </div>
          {visiblePhotos.length ? (
            <div className="reference-survey-photos">
              {visiblePhotos.map(({ photo, measurements }, index) => (
                <figure key={photo.originalPhotoVersionId ?? photo.id}>
                  <div className="reference-survey-photo-image">
                    <SurveyPhotoWithMeasurements
                      photo={photo}
                      alt={`Survey evidence ${index + 1}`}
                      measurements={measurements}
                      variant="thumbnail"
                    />
                  </div>
                  <span>{index + 1}</span>
                  <figcaption>Photo {index + 1}</figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <div className="reference-inline-empty">
              <strong>
                {mockupWorkspace
                  ? "No survey photos yet"
                  : "Survey photos unavailable"}
              </strong>
              <span>
                {mockupWorkspace
                  ? "Open Survey to upload real site evidence."
                  : "Open Survey to retry loading saved site evidence."}
              </span>
            </div>
          )}
          <div className="reference-section-actions">
            <button
              className="button primary"
              type="button"
              onClick={() => onStageChange("survey")}
            >
              {currentSurveyCard?.complete
                ? "View Survey Results"
                : "Continue Survey"}
            </button>
            <button
              className="button secondary"
              type="button"
              onClick={() => onStageChange("survey")}
            >
              Edit Survey
            </button>
          </div>
        </div>
      </section>

      <section
        className="reference-project-section reference-mockups-section"
        id="mockups"
        aria-labelledby="mockups-title"
      >
        <div className="reference-section-heading">
          <h2 id="mockups-title">Mockups</h2>
          <div>
            <button
              className="button secondary"
              type="button"
              onClick={() => onStageChange("mockups")}
            >
              Select Mockups
            </button>
            <details className="reference-new-mockup">
              <summary className="button primary">
                <span aria-hidden="true">✦</span>
                <span>New Mockup</span>
                <span aria-hidden="true">⌄</span>
              </summary>
              <div className="reference-new-mockup-menu">
                {mockupItems.map((sign) => (
                  <button
                    key={sign.id}
                    type="button"
                    aria-label={`${sign.name} Mockup`}
                    disabled={!sign.persisted}
                    onClick={() =>
                      router.push(
                        `/projects/${encodeURIComponent(workspace.project.id)}/mockups/new?signId=${encodeURIComponent(sign.id)}`,
                      )
                    }
                  >
                    <SignPinIcon
                      className="sign-pin-inline"
                      color={sign.color}
                      shape={sign.shape}
                      border={sign.border}
                      label={sign.pinLabel}
                    />
                    <strong>{sign.name} Mockup</strong>
                  </button>
                ))}
                {mapEditorSigns.length === 0 ? (
                  <p>Add a Sign before creating a mockup.</p>
                ) : null}
              </div>
            </details>
            <a className="button secondary" href="#project-administration">
              Plan Signs
            </a>
          </div>
        </div>
        <div className="reference-mockup-list">
          {mockupItems.map((sign) => {
            const asset = sign.previewAsset;
            const statusTitle =
              sign.latestStatus === "QUEUED"
                ? "Mockup queued"
                : sign.latestStatus === "RUNNING"
                  ? "Creating mockup"
                  : sign.latestStatus === "FAILED"
                    ? "Mockup generation failed"
                    : null;
            const statusDescription =
              sign.latestStatus === "QUEUED"
                ? "Generation is queued for this photo."
                : sign.latestStatus === "RUNNING"
                  ? "Generation is running for this photo."
                  : sign.latestStatus === "FAILED"
                    ? "The last generation attempt failed. Try again when ready."
                    : null;
            return (
              <article className="reference-mockup-item" key={sign.id}>
                {asset ? (
                  <a
                    href={`/projects/${encodeURIComponent(workspace.project.id)}/mockups/new?signId=${encodeURIComponent(sign.id)}${asset.photoVersionId ? `&photoId=${encodeURIComponent(asset.photoVersionId)}` : ""}`}
                    aria-label={`Open ${sign.name} mockup`}
                    style={{
                      display: "block",
                      color: "inherit",
                      textDecoration: "none",
                    }}
                  >
                    <figure>
                      <Image
                        unoptimized
                        width={asset.widthPixels ?? 1200}
                        height={asset.heightPixels ?? 800}
                        src={asset.assetUrl}
                        alt={`${sign.name} day mockup`}
                      />
                      <div className="reference-mockup-overlay">
                        <span
                          className="reference-mockup-sign-marker"
                          aria-label={sign.name}
                        >
                          <SignPinIcon
                            className="sign-pin-inline"
                            color={sign.color}
                            shape={sign.shape}
                            border={sign.border}
                            label={sign.pinLabel}
                          />
                          <strong>{sign.name}</strong>
                        </span>
                        <span className="reference-mockup-status-group">
                          <span className="reference-mockup-mode">
                            {sign.hasNightView ? "Day + Night" : "Day"}
                          </span>
                          <span
                            className="reference-mockup-ready"
                            aria-label="Mockup ready"
                            title="Mockup ready"
                          >
                            ✓
                          </span>
                        </span>
                      </div>
                      <span>{sign.hasNightView ? "Day + Night" : "Day"}</span>
                    </figure>
                  </a>
                ) : (
                  <div className="reference-inline-empty">
                    <div className="reference-mockup-empty-label">
                      <SignPinIcon
                        className="sign-pin-inline"
                        color={sign.color}
                        shape={sign.shape}
                        border={sign.border}
                        label={sign.pinLabel}
                      />
                      <strong>{sign.name}</strong>
                    </div>
                    <strong>
                      {statusTitle ??
                        (sign.persisted
                          ? "No rendered mockup yet"
                          : "Sign not saved yet")}
                    </strong>
                    <span>
                      {statusDescription ??
                        (sign.persisted
                          ? "Create a real concept for this Sign."
                          : "Place this Sign on the map to save it before creating a mockup.")}
                    </span>
                  </div>
                )}
              </article>
            );
          })}
          {!mockupItems.length ? (
            <div className="reference-inline-empty">
              <strong>No Signs ready for mockups</strong>
              <span>Plan a Sign to begin.</span>
            </div>
          ) : null}
        </div>
      </section>

      <section
        className="reference-project-section"
        id="proposals"
        aria-labelledby="proposal-overview-title"
      >
        <h2 id="proposal-overview-title">Proposals</h2>
        <div className="project-overview-card reference-proposal-card">
          <div className="reference-proposal-cover-group">
            <div className="reference-proposal-copy">
              <h3>
                {readyProposalCount} proposal-ready mockup
                {readyProposalCount === 1 ? "" : "s"}
              </h3>
              <p>Build a client-ready proposal from completed mockups.</p>
            </div>
            <button
              className="reference-proposal-cover"
              type="button"
              aria-label="Open Proposal"
              style={
                {
                  "--proposal-accent": coverPreview.accentColor,
                } as CSSProperties
              }
              onClick={() =>
                router.push(projectProposalHref(String(workspace.project.id)))
              }
            >
              <strong className="reference-proposal-cover-title">
                {coverPreview.title}
              </strong>
              <span className="reference-proposal-cover-rule" />
              <span className="reference-proposal-cover-kicker">
                {coverPreview.kicker}
              </span>
              {coverPreview.showLogo ? (
                <span className="reference-proposal-cover-logo">
                  {coverPreview.logoUrl ? (
                    // Client-side recolored data URL; next/image cannot optimize it.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={coverLogoResolved ?? coverPreview.logoUrl}
                      alt=""
                    />
                  ) : (
                    <span>{coverPreview.title}</span>
                  )}
                </span>
              ) : null}
              <span className="reference-proposal-cover-label">
                Prepared for:
              </span>
              <strong className="reference-proposal-cover-name">
                {coverPreview.preparedFor}
              </strong>
              {coverPreview.address ? (
                <span className="reference-proposal-cover-address">
                  {coverPreview.address}
                </span>
              ) : null}
              {coverPreview.date !== "Date: " ? (
                <span className="reference-proposal-cover-date">
                  {coverPreview.date}
                </span>
              ) : null}
              <span className="reference-proposal-cover-rule reference-proposal-cover-rule-bottom" />
              <span className="reference-proposal-cover-footer">
                <span>{coverPreview.footerContact}</span>
                <span>{coverPreview.pageLabel}</span>
              </span>
            </button>
          </div>
          <button
            className="button primary"
            type="button"
            onClick={() =>
              router.push(projectProposalHref(String(workspace.project.id)))
            }
          >
            {draft.proposal.published ? "Open Proposal" : "Build Proposal"}
          </button>
        </div>
      </section>

      <ProjectDetailsDialog
        open={detailsDialogOpen}
        workspace={workspace}
        onOpenChange={(next) => {
          setDetailsDialogOpen(next);
          if (!next)
            requestAnimationFrame(() => editButtonRef.current?.focus());
        }}
        onSaved={onProjectRefresh}
      />
    </div>
  );
}

type ProjectDetailIconName =
  | "edit"
  | "pin"
  | "copy"
  | "user"
  | "users"
  | "file"
  | "calendar";

function ProjectDetailIcon({
  name,
}: Readonly<{ name: ProjectDetailIconName }>) {
  const path =
    name === "edit" ? (
      <>
        <path d="m4 16 1-4 8.5-8.5a1.8 1.8 0 0 1 2.5 2.5L7.5 14.5 4 16Z" />
        <path d="m12.5 4.5 3 3" />
      </>
    ) : name === "pin" ? (
      <>
        <path d="M10 17s5-4.6 5-9a5 5 0 0 0-10 0c0 4.4 5 9 5 9Z" />
        <circle cx="10" cy="8" r="1.7" />
      </>
    ) : name === "copy" ? (
      <>
        <rect x="6.5" y="6.5" width="10" height="10" rx="1.5" />
        <path d="M13.5 6.5v-3h-10v10h3" />
      </>
    ) : name === "user" ? (
      <>
        <circle cx="10" cy="6.5" r="3" />
        <path d="M4.5 17c.5-3.2 2.3-5 5.5-5s5 1.8 5.5 5" />
      </>
    ) : name === "users" ? (
      <>
        <circle cx="7.5" cy="7" r="2.5" />
        <circle cx="14" cy="8" r="2" />
        <path d="M2.8 17c.4-3.2 2-5 4.7-5s4.3 1.8 4.7 5M12 13c2.8-.6 4.6.8 5.2 3.5" />
      </>
    ) : name === "file" ? (
      <>
        <path d="M5 2.5h7l3 3V17.5H5v-15Z" />
        <path d="M12 2.5v3h3M8 10h4M8 13h4" />
      </>
    ) : (
      <>
        <rect x="3.5" y="5" width="13" height="12" rx="2" />
        <path d="M6.5 3v4M13.5 3v4M3.5 9h13" />
      </>
    );
  return (
    <svg
      className="project-detail-icon"
      aria-hidden="true"
      fill="none"
      viewBox="0 0 20 20"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    >
      {path}
    </svg>
  );
}

function formatDate(value: string | null): string {
  if (!value || Number.isNaN(Date.parse(value))) return "not available";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function projectDetailsFromWorkspace(
  workspace: WorkspaceScreenData,
): ProjectDetailsDisplay {
  const contact = workspace.contacts[0];
  return {
    address: workspace.address,
    contactName: contact?.name ?? "",
    contactEmail: contact?.email ?? "",
    contactRole: contact?.role ?? "PRIMARY",
    surveyors: workspace.surveyors.length
      ? `${workspace.surveyors.length} assigned`
      : "",
    notes: workspace.notes,
  };
}

function mapPlacementUpdateMessage(
  signName: string,
  x: number,
  y: number,
): string {
  return `${signName} moved to ${Math.round(x * 100)}% horizontal and ${Math.round(y * 100)}% vertical.`;
}

function workspaceMapsToDraftMaps(
  workspace: WorkspaceScreenData,
): readonly DraftMap[] {
  return workspace.maps.map((map) => {
    const surface = projectMapSurface(workspace.project.id, map);
    const type: DraftMap["type"] =
      map.type === "FLOOR_PLAN" || map.type === "INTERIOR"
        ? map.type
        : "SATELLITE";
    return {
      id: map.id,
      label: map.label,
      type,
      imageUrl: surface.kind === "IMAGE" ? surface.src : null,
      file: null,
      assetHash: map.assetHash,
    };
  });
}

function workspaceSignsToDraftSigns(
  signs: WorkspaceScreenData["signs"],
): readonly DraftSign[] {
  return signs.map((sign, index) => ({
    id: sign.id,
    name: sign.name,
    color: sign.color,
    shape: sign.shape,
    border: sign.border,
    pinLabel: sign.pinLabel || `S${index + 1}`,
    placements: Object.fromEntries(
      sign.placements.map((placement) => [
        placement.mapId,
        { x: placement.x, y: placement.y },
      ]),
    ),
  }));
}
