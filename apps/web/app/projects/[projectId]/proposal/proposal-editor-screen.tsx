"use client";

/* eslint-disable @next/next/no-img-element */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { flushSync } from "react-dom";

import { ApplicationShell } from "../../../application-shell";
import type { AccountIdentity } from "../../../../src/lib/auth/account-presentation";
import type { WorkspaceAccess } from "../../../../src/lib/auth/workspace-access";
import { loadMockupWorkspace } from "../../../../src/lib/projects/mockup-client";
import { subscribeProjectArtifactChanges } from "../../../../src/lib/projects/project-artifacts-events";
import { subscribeProjectRealtimeChange } from "../../../../src/lib/projects/project-realtime-events";
import { loadCurrentMockupGeneration } from "../../../../src/lib/projects/mockup-generation-client";
import { submitProjectWorkflowAction } from "../../../../src/lib/projects/project-workflow-client";
import type { MockupWorkspace } from "../../../../src/lib/projects/mockup-read-model";
import { projectStatusInputFromRow, projectStatusPresentation } from "../../project-list-model";
import { projectStageHref } from "../../project-ui-model";
import { SignPinIcon } from "../../sign-map-editor";
import {
  loadPersistedBudget,
  readPreview,
  type LoadedBudget,
} from "../mockups/new/proposal-budget-persistence";
import type { ProposalDetailsProps } from "../mockups/new/proposal-details";
import {
  formatProposalDimension,
  formatProposalMoney,
} from "../mockups/new/proposal-details-model";
import {
  readLegacyArtworkInk,
  ProposalFrontView,
  ProposalSectionView,
} from "../mockups/new/proposal-details-diagrams";
import {
  draftArtworksForPhoto,
  proposalArtworkForSign,
} from "../mockups/new/proposal-details-artwork";
import {
  legacyArtworkSource,
  proposalDetailsForMockup,
  proposalMeasurementsForPhoto,
} from "../mockups/new/proposal-details-data";
import {
  proposalSignatureSnapshot,
  type ProposalSignatureSnapshot,
} from "../../../../src/lib/signatures/signature-snapshot";
import { SignatureDialog } from "./signature-dialog";
import { SignatureLinkDialog } from "./signature-link-dialog";
import { captureProposalPdf } from "./proposal-pdf";
import { readProposalPreferenceColors } from "../mockups/new/proposal-preference-colors";
import {
  conceptConfigFor,
  DEFAULT_PROPOSAL_EDITOR_DRAFT,
  patchConceptConfig,
  isProposalSaved,
  proposalConceptsFromWorkspace,
  proposalPublishActions,
  projectField,
  type ProposalConcept,
  type ProposalConceptConfig,
  type ProposalEditorDraft,
} from "./proposal-editor-model";
import {
  buildProposalMapSurface,
  type ProposalMapRecord,
} from "./proposal-map-model";
import {
  buildProjectGoogleMapsEmbedUrl,
  type ProjectMapLocation,
} from "../../project-map-model";
import { proposalMapPinsForSigns } from "./proposal-map-pins-model";
import { subscribeSignatureDocumentUpdate } from "../../../../src/lib/signatures/signature-document-events";
import { signatureMessage } from "../../../../src/lib/signatures/signature-model";
import { useFaceColoredLogo } from "./use-transparent-logo";
import styles from "./proposal-editor-screen.module.css";

type Props = Readonly<{
  projectId: string;
  signId: string;
  photoId: string;
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
  roleLabel?: string;
}>;

type StoredSellerSignature = Readonly<{
  dataUrl: string;
  signerName: string;
  signedAt: string;
}>;

/** Renders the user-uploaded artwork recolored to the selected face colour. */
function FaceColoredLogo({
  source,
  faceColor,
  alt,
}: Readonly<{ source: string; faceColor: string; alt: string }>) {
  const resolved = useFaceColoredLogo(source, faceColor);
  return <img src={resolved ?? source} alt={alt} />;
}

function formatSignatureDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US");
}

function signatureTokenFromLink(link: string): string | null {
  try {
    const url = new URL(link, window.location.origin);
    const signIndex = url.pathname.split("/").indexOf("sign");
    const token = signIndex >= 0 ? url.pathname.split("/")[signIndex + 1] : "";
    return token ? decodeURIComponent(token) : null;
  } catch {
    return null;
  }
}

const asText = (value: unknown): string =>
  typeof value === "string"
    ? value
    : value === null || value === undefined
      ? ""
      : String(value);
const rowsOf = (value: unknown): readonly Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.filter(
        (row): row is Record<string, unknown> =>
          Boolean(row) && typeof row === "object",
      )
    : [];
const complementPercent = (value: string): string => {
  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) return "";
  const remainder = 100 - parsed;
  return Number.isInteger(remainder)
    ? String(remainder)
    : String(Math.round(remainder * 100) / 100);
};
const COMPANY_FOOTER = {
  name: "Signflow",
  contact: "support@signflow.app | https://signflow.app",
  address: "75 W Center St Provo, UT 84601",
  shortContact: "Signflow: support@signflow.app",
};

export function ProposalEditorScreen({
  projectId,
  signId,
  photoId,
  access,
  accountIdentity,
  roleLabel,
}: Props) {
  const router = useRouter();
  const [project, setProject] = useState<Readonly<
    Record<string, unknown>
  > | null>(null);
  const [projectWorkspace, setProjectWorkspace] = useState<Readonly<
    Record<string, unknown>
  > | null>(null);
  const [workspace, setWorkspace] = useState<MockupWorkspace | null>(null);
  const [artifactRevision, setArtifactRevision] = useState(0);
  const [detailsByConcept, setDetailsByConcept] = useState<
    ReadonlyMap<ProposalConcept, ProposalDetailsProps>
  >(new Map());
  const [loadedConcepts, setLoadedConcepts] = useState<
    readonly ProposalConcept[] | null
  >(null);
  const [budget, setBudget] = useState<{
    concept: ProposalConcept;
    value: LoadedBudget;
  } | null>(null);
  const [failedMapIds, setFailedMapIds] = useState<readonly string[]>([]);
  const [draft, setDraft] = useState<ProposalEditorDraft>(
    DEFAULT_PROPOSAL_EDITOR_DRAFT,
  );
  const [hydratedKey, setHydratedKey] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<
    "SAVED" | "SAVING" | "PUBLISHING" | "PUBLISHED" | "ERROR"
  >("SAVED");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [signatureDialogOpen, setSignatureDialogOpen] = useState(false);
  const [signatureSaveNotice, setSignatureSaveNotice] = useState(false);
  const [signatureBusy, setSignatureBusy] = useState(false);
  const [signatureError, setSignatureError] = useState<string | null>(null);
  const [syncingPdf, setSyncingPdf] = useState(false);
  const [signatureMenuOpen, setSignatureMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingSignedPdf, setExportingSignedPdf] = useState(false);
  const [exportSignedPdfError, setExportSignedPdfError] = useState<
    string | null
  >(null);
  const [signatureLink, setSignatureLink] = useState<string | null>(null);
  const [signatureStatus, setSignatureStatus] = useState<string | null>(null);
  const [signatureLinkDialogOpen, setSignatureLinkDialogOpen] = useState(false);
  const [signatureLinkCopied, setSignatureLinkCopied] = useState(false);
  const [sellerSignature, setSellerSignature] =
    useState<StoredSellerSignature | null>(null);
  const [clientSignature, setClientSignature] =
    useState<StoredSellerSignature | null>(null);
  const accentRef = useRef<HTMLInputElement>(null);
  const proposalPreviewRef = useRef<HTMLElement | null>(null);

  const captureCurrentProposalPdf = useCallback(async () => {
    const proposalPreview = proposalPreviewRef.current;
    if (!proposalPreview) throw new Error("PROPOSAL_PDF_MISSING");
    return captureProposalPdf(proposalPreview);
  }, []);

  useEffect(() => {
    const reload = () => setArtifactRevision((revision) => revision + 1);
    const stopArtifacts = subscribeProjectArtifactChanges(projectId, reload);
    const stopRealtime = subscribeProjectRealtimeChange(projectId, reload);
    return () => {
      stopArtifacts();
      stopRealtime();
    };
  }, [projectId]);

  useEffect(() => {
    const controller = new AbortController();
    const readWorkspace: typeof fetch = async (url, init) => {
      const response = await readPreview(url, init);
      if (
        !controller.signal.aborted &&
        [401, 403, 404].includes(response.status)
      ) {
        setWorkspace(null);
        setProject(null);
        setProjectWorkspace(null);
        controller.abort();
      }
      return response;
    };
    void (async () => {
      try {
        const response = await readWorkspace(
          `/api/projects/${encodeURIComponent(projectId)}`,
          {
            signal: controller.signal,
          },
        );
        if (response.ok) {
          const body = (await response.json()) as {
            workspace?: { project?: Readonly<Record<string, unknown>> };
          };
          if (controller.signal.aborted) return;
          setProject(body.workspace?.project ?? null);
          setProjectWorkspace(body.workspace ?? null);
        }
      } catch {
        // The editor still renders with a generic title when project data is unavailable.
      }
      if (controller.signal.aborted) return;
      try {
        const mockups = await loadMockupWorkspace(projectId, {
          signal: controller.signal,
          fetcher: readWorkspace,
          selectedDisplay: { signId, photoId },
        });
        if (!controller.signal.aborted) setWorkspace(mockups);
      } catch {
        // A signed-out user sees the empty preview state.
      }
    })();
    return () => controller.abort();
  }, [projectId, signId, photoId, artifactRevision]);

  const concepts = useMemo(
    () => proposalConceptsFromWorkspace(workspace, projectId),
    [workspace, projectId],
  );
  const requestedId = signId && photoId ? `${signId}:${photoId}` : "";
  const activeConcept =
    concepts.find((concept) => concept.id === requestedId) ??
    concepts[0] ??
    null;
  const storageKey = `signflow:proposal-editor:${projectId}:proposal`;
  const legacyStoragePrefix = `signflow:proposal-editor:${projectId}:`;
  const accentStorageKey = `signflow:proposal-editor-accent:${projectId}`;

  // A refreshed workspace creates new concept objects. Never pair a new
  // image with the previous job's dimensions or estimate, even for one render.
  const detailsFor = (concept: ProposalConcept | null) =>
    concept ? (detailsByConcept.get(concept) ?? null) : null;
  const fullProposalDetails = detailsFor(activeConcept);
  const shownBudget = budget?.concept === activeConcept ? budget.value : null;
  // The editor can restore an explicitly saved visual-only budget for
  // reference. It must not authorize a published price or signature.
  const savedEstimate =
    shownBudget?.persisted &&
    fullProposalDetails?.accuracy !== "VISUAL_ONLY" &&
    !fullProposalDetails?.elements?.some((item) => item.accuracy === "VISUAL_ONLY")
      ? shownBudget.result
      : null;
  const loadingDetails = loadedConcepts !== concepts;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setDetailsByConcept(new Map());
    setBudget(null);
    setLoadedConcepts(null);
    if (!workspace || workspace.projectId !== projectId) return;
    const load = async (concept: ProposalConcept) => {
      const sign = workspace.signs.find((item) => item.id === concept.signId);
      const photo = sign?.photos.find((item) => item.id === concept.photoId);
      if (!sign || !photo || concept.generationId === "uncreated") return;
      const { job } = await loadCurrentMockupGeneration(
        projectId,
        sign.id,
        photo.id,
        { currentJobId: concept.generationId, signal, fetcher: readPreview },
      );
      if (
        signal.aborted ||
        !job ||
        job.id !== concept.generationId ||
        job.cleanupVersionId !== (photo.activeCleanupVersionId ?? null) ||
        (job.status !== "SUCCEEDED" && job.status !== "MANUAL_REVIEW")
      )
        return;
      const photoArtworks = sign.artworks.filter(
        (item) => item.photoVersionId === photo.id,
      );
      const selected = proposalArtworkForSign(
        job,
        sign.artworks,
        photoArtworks,
        photo.id,
      );
      if (!selected.generation) return;
      const measurements = proposalMeasurementsForPhoto(sign, photo.id);
      const drafts = draftArtworksForPhoto(job, photoArtworks);
      const legacySource = measurements.length
        ? legacyArtworkSource(job, selected.artwork, photo.id, projectId)
        : null;
      const legacyArtworkInk = legacySource
        ? await readLegacyArtworkInk(legacySource, signal)
        : null;
      if (signal.aborted) return;
      const details = proposalDetailsForMockup({
        legacyArtworkInk,
        projectId,
        signName: sign.name,
        photo,
        artworks: sign.artworks,
        photoArtworks: photoArtworks.filter((asset) => !drafts.includes(asset)),
        measurement: measurements[0] ?? null,
        measurements,
        generation: selected.generation,
        artwork: selected.artwork,
        includeCandidateInputs: job.status === "MANUAL_REVIEW",
      });
      const savedColors = readProposalPreferenceColors({
        projectId,
        signId: sign.id,
        photoId: photo.id,
        artworkId: selected.artwork?.id ?? null,
      });
      const colors = {
        face: details.colors?.face ?? savedColors.face,
        return: details.colors?.return ?? savedColors.return,
        led: details.colors?.led ?? savedColors.led,
      };
      if (signal.aborted) return;
      const resolved = { ...details, colors };
      setDetailsByConcept((current) => new Map(current).set(concept, resolved));
      // One budget request per active generation, independent of React
      // replaying an updater or rendering the other cards.
      if (concept !== activeConcept || job.autoRefine) return;
      const value = await loadPersistedBudget(
        {
          ...details,
          projectId,
          signId: sign.id,
          photoId: photo.id,
          generationId: job.id,
        },
        (url, init) => readPreview(url, { ...init, signal }),
        "PREVIEW",
      );
      if (value && !signal.aborted) setBudget({ concept, value });
    };
    // A missing concept must not hide the remaining signs. Limit concurrent
    // generation reads because each may also sign two image URLs.
    const pending = concepts.filter((item) => item !== activeConcept);
    if (activeConcept) pending.unshift(activeConcept);
    const next = async () => {
      while (!signal.aborted) {
        const item = pending.shift();
        if (!item) return;
        await load(item).catch(() => null);
      }
    };
    void Promise.all(
      Array.from({ length: Math.min(pending.length, 3) }, next),
    ).then(() => {
      if (!signal.aborted) setLoadedConcepts(concepts);
    });
    return () => controller.abort();
  }, [projectId, workspace, concepts, activeConcept]);

  useEffect(() => {
    setHydratedKey(null);
    let savedAccent: string | null = null;
    try {
      savedAccent = window.localStorage.getItem(accentStorageKey);
    } catch {
      // Ignore unavailable storage; the draft-level colour still applies.
    }
    const accent =
      savedAccent && /^#[0-9a-fA-F]{6}$/.test(savedAccent) ? savedAccent : null;
    const normalize = (
      parsed: Partial<ProposalEditorDraft>,
      sourceConceptId: string,
    ): ProposalEditorDraft => {
      const images = {
        ...DEFAULT_PROPOSAL_EDITOR_DRAFT.images,
        ...parsed.images,
      };
      const specs = {
        ...DEFAULT_PROPOSAL_EDITOR_DRAFT.specs,
        ...parsed.specs,
      };
      const mapLabel = parsed.mapLabel ?? DEFAULT_PROPOSAL_EDITOR_DRAFT.mapLabel;
      // Migrate a legacy single-concept draft into conceptConfigs so every
      // card starts from the previously saved map label / images / specs.
      const conceptConfigs =
        parsed.conceptConfigs && Object.keys(parsed.conceptConfigs).length
          ? parsed.conceptConfigs
          : { [sourceConceptId]: { mapLabel, images, specs } };
      return {
        ...DEFAULT_PROPOSAL_EDITOR_DRAFT,
        ...parsed,
        accentColor:
          accent ?? parsed.accentColor ?? DEFAULT_PROPOSAL_EDITOR_DRAFT.accentColor,
        conceptId: sourceConceptId,
        mapLabel,
        images,
        specs,
        conceptConfigs,
        pricing: { ...DEFAULT_PROPOSAL_EDITOR_DRAFT.pricing, ...parsed.pricing },
        payment: { ...DEFAULT_PROPOSAL_EDITOR_DRAFT.payment, ...parsed.payment },
      };
    };
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<ProposalEditorDraft>;
        setDraft(normalize(parsed, activeConcept?.id ?? "default"));
      } else {
        // Look for a legacy per-concept draft to carry forward.
        let legacyDraft: ProposalEditorDraft | null = null;
        try {
          for (let index = 0; index < window.localStorage.length; index += 1) {
            const key = window.localStorage.key(index);
            if (!key?.startsWith(legacyStoragePrefix)) continue;
            const parsed = JSON.parse(
              window.localStorage.getItem(key) ?? "{}",
            ) as Partial<ProposalEditorDraft>;
            const sourceId =
              key.slice(legacyStoragePrefix.length) || activeConcept?.id || "default";
            legacyDraft = normalize(parsed, sourceId);
            break;
          }
        } catch {
          // Ignore malformed legacy drafts.
        }
        setDraft(
          legacyDraft ?? {
            ...DEFAULT_PROPOSAL_EDITOR_DRAFT,
            accentColor: accent ?? DEFAULT_PROPOSAL_EDITOR_DRAFT.accentColor,
            conceptId: activeConcept?.id ?? "default",
          },
        );
      }
    } catch {
      setDraft({
        ...DEFAULT_PROPOSAL_EDITOR_DRAFT,
        accentColor: accent ?? DEFAULT_PROPOSAL_EDITOR_DRAFT.accentColor,
        conceptId: activeConcept?.id ?? "default",
      });
    }
    setHydratedKey(storageKey);
  }, [activeConcept?.id, storageKey, accentStorageKey, legacyStoragePrefix]);

  useEffect(() => {
    if (!activeConcept?.id || hydratedKey !== storageKey) return;
    setSaveState("SAVING");
    const persist = () => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(draft));
        window.localStorage.setItem(accentStorageKey, draft.accentColor);
      } catch {
        // Persistence is best-effort; the in-memory draft still works.
      }
    };
    const timer = window.setTimeout(() => {
      persist();
      setSaveState((state) => state === "SAVING" ? "SAVED" : state);
    }, 400);
    window.addEventListener("pagehide", persist);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", persist);
    };
  }, [draft, activeConcept?.id, hydratedKey, storageKey, accentStorageKey]);

  const patchDraft = useCallback(
    (patch: Partial<ProposalEditorDraft>) =>
      setDraft((current) => ({ ...current, ...patch })),
    [],
  );

  const conceptConfig = useCallback(
    (conceptId: string): ProposalConceptConfig =>
      conceptConfigFor(draft, conceptId),
    [draft],
  );

  const patchConcept = useCallback(
    (conceptId: string, patch: Partial<ProposalConceptConfig>) =>
      setDraft((current) => patchConceptConfig(current, conceptId, patch)),
    [],
  );

  const statusInput = projectStatusInputFromRow(project ?? {});
  const proposalSaved = isProposalSaved(statusInput.currentMilestone);
  const statusLabel = projectStatusPresentation(
    statusInput.currentMilestone,
    statusInput.dealOutcome,
    statusInput.surveyStatus,
    statusInput.hasCurrentMockup,
  ).label;
  const projectVersion =
    typeof project?.version === "number"
      ? project.version
      : typeof project?.version === "string"
        ? Number.parseInt(project.version, 10)
        : Number.NaN;

  const saveProposal = useCallback(async () => {
    if (!project || !Number.isInteger(projectVersion) || projectVersion <= 0) {
      setSaveState("ERROR");
      setSaveError("Project version is unavailable. Refresh and try again.");
      return;
    }
    const priceCents = savedEstimate?.estimate.totalCents ?? 0;
    if (!Number.isInteger(priceCents) || priceCents <= 0) {
      setSaveState("ERROR");
      setSaveError(
        "Calculate a price estimate in the proposal card before saving.",
      );
      return;
    }
    const conceptName = activeConcept?.label.trim();
    if (!conceptName) {
      setSaveState("ERROR");
      setSaveError("Select a mockup concept before saving the proposal.");
      return;
    }
    const milestone = statusInput.currentMilestone;
    const actions = proposalPublishActions(milestone);
    // A published proposal is immutable. Replaying publish steps from a
    // terminal milestone is illegal and surfaces as PROJECT_WORKFLOW_CONFLICT.
    // Treat it as already saved instead of issuing a doomed write.
    if (actions.length === 0) {
      if (!["proposal_published", "agreement_executed", "handoff_released"].includes(milestone)) {
        setSaveState("ERROR");
        setSaveError("Refresh the project to verify its stage before saving.");
        return;
      }
      setSaveError(null);
      setSaveState("PUBLISHED");
      return;
    }

    setSaveError(null);
    setSaveState("PUBLISHING");
    let version = projectVersion;
    let currentMilestone = milestone;
    try {
      for (const action of actions) {
        let payload: Record<string, unknown>;
        if (action === "SAVE_SURVEY") {
          const measurementReference = fullProposalDetails
            ? `Saved mockup measurement ${formatProposalDimension(fullProposalDetails.widthInches)} x ${formatProposalDimension(fullProposalDetails.heightInches)}`
            : "Saved mockup measurement from proposal";
          payload = {
            measurementReference,
            conditions: `Survey evidence recorded for ${conceptName}`,
          };
        } else if (action === "SELECT_CONCEPT") {
          payload = { conceptName };
        } else {
          payload = { priceCents, published: true };
        }
        const result = await submitProjectWorkflowAction({
          projectId,
          expectedVersion: version,
          action,
          payload,
        });
        version = result.resultingVersion;
        currentMilestone = result.milestone;
      }
      // Keep both fields in sync so an immediate "Save again" reads the
      // terminal milestone and is treated as a no-op instead of replaying.
      setProject((current) =>
        current
          ? {
              ...current,
              version,
              current_milestone: currentMilestone,
            }
          : current,
      );
      setSaveState("PUBLISHED");
    } catch (error) {
      setSaveState("ERROR");
      setSaveError(
        error instanceof Error
          ? `${error.message}. Refresh and try again.`
          : "Proposal could not be saved.",
      );
    }
  }, [
    project,
    projectVersion,
    statusInput.currentMilestone,
    projectId,
    savedEstimate,
    activeConcept,
    fullProposalDetails,
  ]);

  const projectName =
    projectField(project, "client_name") ||
    projectField(project, "name") ||
    "Project";
  const address = projectField(project, "address");
  const pricingSheet = shownBudget
    ? (() => {
        const estimate = shownBudget.result.estimate;
        return {
          rows: [
            ["Materials", estimate.materialsCents],
            ["Labor", estimate.laborCents],
            ["Installation", estimate.installationCents],
            ["Add-ons", estimate.addOnsCents],
          ] as const,
          subtotalCents: estimate.subtotalCents,
          totalCents: estimate.totalCents,
        };
      })()
    : null;

  const projectMaps = useMemo<readonly ProposalMapRecord[]>(
    () =>
      rowsOf(projectWorkspace?.maps).map((map) => ({
        id: asText(map.id),
        label: asText(map.label) || "Project map",
        type: asText(map.map_type ?? map.type) || "SATELLITE",
        assetHash: asText(map.asset_hash ?? map.assetHash) || null,
      })),
    [projectWorkspace?.maps],
  );

  useEffect(() => {
    setFailedMapIds([]);
  }, [projectId, draft.mapLabel]);

  const site = rowsOf(projectWorkspace?.sites)[0] ?? {};
  const addressLine1 = asText(
    site.address_line_1 ?? site.address_line1 ?? site.addressLine1,
  );
  const siteCity = asText(site.city);
  const siteRegion = asText(site.region);
  const sitePostalCode = asText(site.postal_code ?? site.postalCode);
  const siteAddress = [addressLine1, siteCity, siteRegion, sitePostalCode]
    .filter(Boolean)
    .join(", ");

  const addressMapUrl = useMemo(() => {
    if (!siteAddress) return null;
    const coordinateOf = (value: unknown): number | null =>
      typeof value === "number" && Number.isFinite(value) ? value : null;
    const location: ProjectMapLocation = {
      addressLine1,
      city: siteCity,
      region: siteRegion,
      postalCode: sitePostalCode,
      countryCode:
        asText(site.country_code ?? site.countryCode ?? "US") || "US",
      latitude: coordinateOf(site.latitude),
      longitude: coordinateOf(site.longitude),
    };
    try {
      return buildProjectGoogleMapsEmbedUrl(
        process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY,
        location,
      );
    } catch {
      return null;
    }
  }, [
    siteAddress,
    addressLine1,
    siteCity,
    siteRegion,
    sitePostalCode,
    site.country_code,
    site.countryCode,
    site.latitude,
    site.longitude,
  ]);

  const mapSurface = useMemo(
    () =>
      buildProposalMapSurface(
        projectId,
        projectMaps,
        draft.mapLabel,
        failedMapIds,
        addressMapUrl,
      ),
    [projectId, projectMaps, draft.mapLabel, failedMapIds, addressMapUrl],
  );
  const selectedMap = mapSurface.map;
  const mapPins = useMemo(
    () =>
      proposalMapPinsForSigns(
        rowsOf(projectWorkspace?.signs),
        selectedMap?.id ?? null,
      ),
    [projectWorkspace?.signs, selectedMap?.id],
  );

  const contact = rowsOf(projectWorkspace?.contacts)[0] ?? {};
  const surveyorCount = rowsOf(projectWorkspace?.surveyors).length;
  const includeMapPage = draft.includeMaps;
  // The preview, print and captured PDF share fixed Letter sheets. Keep
  // drawings aligned with their rows and count continuations before pricing.
  const conceptSheets = concepts.flatMap((concept) => {
    const config = conceptConfig(concept.id);
    const details = detailsFor(concept);
    const elements = details?.elements;
    const { measurement, crossSection, perElementDimensions, signElements } =
      config.specs;
    const count = elements?.length || 1;
    const capacity =
      measurement || crossSection || signElements
        ? 3
        : perElementDimensions
          ? 16
          : count;
    return Array.from({ length: Math.ceil(count / capacity) }, (_, index) => {
      const start = index * capacity;
      return {
        concept,
        config,
        key: `concept:${concept.id}:${index}`,
        first: index === 0,
        details:
          details && elements && count > capacity
            ? { ...details, elements: elements.slice(start, start + capacity) }
            : details,
      };
    });
  });
  const pages = [
    "cover",
    "summary",
    "solution",
    "proof",
    ...(includeMapPage ? ["map"] : []),
    ...conceptSheets.map((sheet) => sheet.key),
    ...(draft.pricing.include ? ["pricing"] : []),
    "terms",
  ];
  const totalPages = pages.length;
  const pageNumber = (key: string) => pages.indexOf(key) + 1;
  const specItemsFor = (config: ProposalConceptConfig) =>
    [
      { label: "Measurement diagram", checked: config.specs.measurement },
      { label: "Cross-section detail", checked: config.specs.crossSection },
      {
        label: "Per-element dimensions",
        checked: config.specs.perElementDimensions,
      },
      { label: "Colors", checked: config.specs.colors },
      { label: "Options", checked: config.specs.options },
      { label: "Sign elements", checked: config.specs.signElements },
    ] as const;
  // The summary page reflects the primary (first) concept's selected specs.
  const primaryConcept = concepts[0] ?? null;
  const primaryConfig = conceptConfigFor(
    draft,
    primaryConcept?.id ?? activeConcept?.id,
  );
  const selectedSpecLabels: string[] = specItemsFor(primaryConfig)
    .filter((item) => item.checked)
    .map((item) => item.label);
  const diagramPropsFor = (
    concept: ProposalConcept | null,
  ): ProposalDetailsProps | null =>
    concept
      ? {
          signName: concept.signName,
          signType: concept.signType,
          widthInches: concept.accuracy === "VISUAL_ONLY" ? null : concept.widthInches,
          heightInches: concept.accuracy === "VISUAL_ONLY" ? null : concept.heightInches,
          depthInches: null,
          accuracy: concept.accuracy,
          artworkUrl: concept.artworkUrl,
          artworkFallbackUrl: concept.artworkFallbackUrl,
          artworkAspectRatio: concept.artworkAspectRatio,
          textLabel: concept.signName,
          faceMaterial: concept.faceMaterial,
          returnMaterial: concept.returnMaterial,
          illumination: concept.illumination,
          mounting: concept.mounting,
        }
      : null;
  const specDiagramsFor = (
    concept: ProposalConcept,
    details: ProposalDetailsProps | null,
  ) => {
    if (!details?.elements?.length) {
      const props = details ?? diagramPropsFor(concept);
      return props ? [{ id: concept.id, props }] : [];
    }
    return details.elements.map((element) => ({
      id: element.id,
      props: {
        ...details,
        ...element,
        signName: element.label,
        signType: element.signType ?? details.signType,
        textLabel: element.textLabel ?? null,
        elements: [element],
      },
    }));
  };
  const dimensionsLabelFor = (
    concept: ProposalConcept | null,
    details = detailsFor(concept),
  ) => {
    const dimensions = (
      size: Pick<ProposalDetailsProps, "widthInches" | "heightInches"> & {
        accuracy?: string;
      },
    ) =>
      size.accuracy === "VISUAL_ONLY"
        ? "VISUAL_ONLY · Not measured"
        : size.widthInches && size.heightInches
          ? `${formatProposalDimension(size.widthInches)} W × ${formatProposalDimension(size.heightInches)} H${size.accuracy === "CALIBRATION_REVIEW_REQUIRED" ? " · Calibration review required" : ""}`
          : "Dimensions to be verified";
    if (
      details?.elements?.length &&
      (details.elements.length > 1 || details !== detailsFor(concept))
    )
      return details.elements
        .map((item) => `${item.label} · ${dimensions(item)}`)
        .join(" / ");
    return details
      ? dimensions(details)
      : concept
        ? dimensions(concept)
        : "Dimensions to be verified";
  };
  const dimensionsLabel = dimensionsLabelFor(activeConcept);
  const activeSignType =
    fullProposalDetails?.signType ?? activeConcept?.signType;
  const signatureSnapshot = useMemo<ProposalSignatureSnapshot>(
    () =>
      proposalSignatureSnapshot({
        projectName,
        address,
        conceptLabel: activeConcept?.label ?? "",
        signType: activeSignType ?? "",
        dimensions: dimensionsLabel,
        priceCents: savedEstimate?.estimate.totalCents ?? 0,
        depositPercent: Number(draft.payment.depositPercent),
        balancePercent: Number(draft.payment.balancePercent),
        notes: draft.notes,
        proposalVersion: Number.isInteger(projectVersion) ? projectVersion : 1,
      }),
    [
      projectName,
      address,
      activeConcept,
      activeSignType,
      dimensionsLabel,
      savedEstimate,
      draft.payment.depositPercent,
      draft.payment.balancePercent,
      draft.notes,
      projectVersion,
    ],
  );
  const accentStyle = {
    "--proposal-accent": draft.accentColor,
  } as CSSProperties;
  const sellerSignatureDate = sellerSignature?.signedAt
    ? formatSignatureDate(sellerSignature.signedAt)
    : "";

  const logoOptions = useMemo(
    () => [
      { key: "none" as const, label: "No artwork", concept: null },
      {
        key: "primary" as const,
        label: "Company logo",
        concept: concepts[0] ?? null,
      },
      {
        key: "secondary" as const,
        label: "Company title",
        concept: concepts[1] ?? null,
      },
    ],
    [concepts],
  );
  const logoConcept =
    logoOptions.find((option) => option.key === draft.companyLogoChoice)
      ?.concept ?? null;
  // Recolor the artwork only when the user explicitly picked "Custom color"
  // for the face. The authoritative colour is frozen in the generation
  // manifest and exposed as concept.faceColor (works on client signature
  // links and other devices). localStorage preferences are a fallback for
  // older workspaces where that projection is unavailable. "From artwork"
  // yields no colour in both sources, so the uploaded artwork is unmodified.
  const faceColorForConcept = useCallback(
    (concept: ProposalConcept | null): string => {
      if (!concept) return "";
      if (/^#[0-9a-f]{6}$/i.test(concept.faceColor)) return concept.faceColor;
      return (
        readProposalPreferenceColors({
          projectId,
          signId: concept.signId,
          photoId: concept.photoId,
        }).face ?? ""
      );
    },
    [projectId],
  );

  useEffect(() => {
    setSignatureLink(null);
    setSignatureStatus(null);
    try {
      const raw = window.localStorage.getItem(
        `signflow.signature.${projectId}`,
      );
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        signUrl?: unknown;
        status?: unknown;
        signatureDataUrl?: unknown;
        signerName?: unknown;
        signedAt?: unknown;
      };
      if (typeof saved.signUrl === "string") {
        setSignatureLink(saved.signUrl);
        setSignatureStatus(
          typeof saved.status === "string" ? saved.status : "SELLER_SIGNED",
        );
      }
      if (typeof saved.signatureDataUrl === "string") {
        setSellerSignature({
          dataUrl: saved.signatureDataUrl,
          signerName:
            typeof saved.signerName === "string"
              ? saved.signerName
              : "Signflow authorization",
          signedAt: typeof saved.signedAt === "string" ? saved.signedAt : "",
        });
      }
    } catch {
      // 忽略损坏的本地签字草稿缓存。
    }
  }, [projectId]);

  const submitSellerSignature = useCallback(
    async (input: { signerName: string; signatureDataUrl: string }) => {
      if (loadingDetails) {
        setSignatureError("PROPOSAL_SPECIFICATIONS_LOADING");
        return;
      }
      // Signing before the proposal is published creates a COMPLETED ceremony
      // that cannot advance the project: the sync gate only accepts
      // proposal_published / pricing_frozen. Block it at the source with an
      // actionable message instead of leaving a completed-but-stale signature.
      if (!proposalSaved) {
        setSignatureError("PROPOSAL_SAVE_REQUIRED");
        return;
      }
      if (
        draft.pricing.include &&
        (!savedEstimate || signatureSnapshot.priceCents <= 0)
      ) {
        setSignatureError(
          shownBudget && !shownBudget.persisted
            ? "PROPOSAL_PRICE_REQUIRED"
            : "PROPOSAL_PRICE_UNAVAILABLE",
        );
        return;
      }
      setSignatureBusy(true);
      setSignatureError(null);
      const previousSellerSignature = sellerSignature;
      const signedAt = new Date().toISOString();
      const nextSellerSignature = {
        dataUrl: input.signatureDataUrl,
        signerName: input.signerName,
        signedAt,
      };
      try {
        // React must paint the seller signature before the page is frozen;
        // otherwise the client receives a proposal without the seller's mark.
        flushSync(() => setSellerSignature(nextSellerSignature));
        const proposalPdfBytes = await captureCurrentProposalPdf();
        const form = new FormData();
        form.set("projectId", String(projectId));
        form.set("expectedVersion", String(projectVersion));
        form.set("snapshot", JSON.stringify(signatureSnapshot));
        form.set("signerName", input.signerName);
        form.set(
          "signature",
          dataUrlToFile(input.signatureDataUrl, "seller-signature.png"),
        );
        form.set(
          "proposalPdf",
          new File([proposalPdfBytes], "proposal.pdf", {
            type: "application/pdf",
          }),
        );
        const response = await fetch("/api/signatures/ceremonies", {
          method: "POST",
          headers: { "idempotency-key": crypto.randomUUID() },
          body: form,
        });
        if (response.status === 413) {
          throw new Error("PROPOSAL_PDF_TOO_LARGE");
        }
        if (!response.ok) {
          const body = (await response.json().catch(() => null)) as {
            code?: string;
          } | null;
          throw new Error(body?.code ?? "SIGNATURE_REQUEST_FAILED");
        }
        const result = (await response.json()) as {
          signUrl?: string;
          status?: string;
        };
        if (!result.signUrl) throw new Error("SIGNATURE_LINK_MISSING");
        const link = result.signUrl;
        const status = result.status ?? "SELLER_SIGNED";
        setClientSignature(null);
        setSignatureLink(link);
        setSignatureStatus(status);
        try {
          window.localStorage.setItem(
            `signflow.signature.${projectId}`,
            JSON.stringify({
              signUrl: link,
              status,
              signatureDataUrl: input.signatureDataUrl,
              signerName: input.signerName,
              signedAt,
            }),
          );
        } catch {
          // The server already accepted the signature. Never prompt a resubmit
          // just because the optional local cache is unavailable.
        }
        setSignatureDialogOpen(false);
      } catch (error) {
        setSellerSignature(previousSellerSignature);
        setSignatureError(
          error instanceof Error && /^(SIGNATURE|PROPOSAL)_/.test(error.message)
            ? error.message
            : "SIGNATURE_REQUEST_FAILED",
        );
      } finally {
        setSignatureBusy(false);
      }
    },
    [
      captureCurrentProposalPdf,
      projectId,
      projectVersion,
      proposalSaved,
      sellerSignature,
      loadingDetails,
      draft.pricing.include,
      savedEstimate,
      shownBudget,
      signatureSnapshot,
    ],
  );

  const syncSignatureDocument = useCallback(async () => {
    if (
      !signatureLink ||
      loadingDetails ||
      (draft.pricing.include && !savedEstimate)
    )
      return false;
    const token = signatureTokenFromLink(signatureLink);
    if (!token) return false;

    setSyncingPdf(true);
    try {
      const bytes = await captureCurrentProposalPdf();
      const form = new FormData();
      form.set("token", token);
      form.set("projectId", String(projectId));
      form.set(
        "proposalPdf",
        new File([bytes], "proposal.pdf", { type: "application/pdf" }),
      );
      const response = await fetch("/api/signatures/refresh-document", {
        body: form,
        method: "POST",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          code?: string;
        } | null;
        throw new Error(body?.code ?? "SIGNATURE_DOCUMENT_REFRESH_FAILED");
      }
      return true;
    } catch {
      // Sync is a background repair step; it must not surface in the UI.
      return false;
    } finally {
      setSyncingPdf(false);
    }
  }, [
    captureCurrentProposalPdf,
    projectId,
    signatureLink,
    loadingDetails,
    draft.pricing.include,
    savedEstimate,
  ]);

  // Newly loaded specifications and budgets belong to the draft only.
  // Opening or refreshing a proposal must never resubmit a signed PDF.
  useEffect(() => {
    if (!signatureLink) {
      setClientSignature(null);
      return;
    }
    const token = signatureTokenFromLink(signatureLink);
    if (!token) return;
    let stopped = false;
    let unsubscribe: (() => void) | null = null;

    const loadClientSignature = async () => {
      try {
        const response = await fetch(
          `/api/signatures/${encodeURIComponent(token)}/party-signature?role=CLIENT`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const payload = (await response.json()) as {
          signatureDataUrl?: string | null;
          signerName?: string | null;
          signedAt?: string | null;
          ceremonyId?: string;
          status?: string;
        };
        if (stopped) return;
        if (payload.status === "COMPLETED" && payload.signatureDataUrl) {
          setClientSignature({
            dataUrl: payload.signatureDataUrl,
            signerName: payload.signerName || "Client",
            signedAt: payload.signedAt || "",
          });
          if (payload.status) setSignatureStatus(payload.status);
        }
        if (
          payload.ceremonyId &&
          !unsubscribe &&
          typeof subscribeSignatureDocumentUpdate === "function"
        ) {
          unsubscribe = subscribeSignatureDocumentUpdate(
            payload.ceremonyId,
            () => void loadClientSignature(),
          );
        }
      } catch {
        // The seller page still works without a live client-signature read.
      }
    };

    void loadClientSignature();
    return () => {
      stopped = true;
      unsubscribe?.();
    };
  }, [signatureLink]);

  const copySignatureLink = useCallback(async () => {
    if (!signatureLink || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(signatureLink);
      setSignatureLinkCopied(true);
    } catch {
      setSignatureLinkCopied(false);
    }
  }, [signatureLink]);

  const downloadSignedPdf = useCallback(async () => {
    const token = signatureLink ? signatureTokenFromLink(signatureLink) : null;
    if (!token || exportingSignedPdf) return;
    setExportingSignedPdf(true);
    setExportSignedPdfError(null);
    try {
      const response = await fetch(
        `/api/signatures/${encodeURIComponent(token)}/document?download=1`,
        { cache: "no-store" },
      );
      if (!response.ok) {
        throw new Error(`Export failed (${response.status})`);
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `signed-proposal-${projectId}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setExportMenuOpen(false);
    } catch {
      setExportSignedPdfError(
        "Could not export the signed PDF. Please try again.",
      );
    } finally {
      setExportingSignedPdf(false);
    }
  }, [signatureLink, projectId, exportingSignedPdf]);

  const header = (
    <>
      <div className={styles.headerActions}>
        <button
          className={styles.headerButton}
          type="button"
          onClick={() => router.back()}
        >
          ← Back
        </button>
        <button
          className={styles.headerButton}
          type="button"
          onClick={() => accentRef.current?.focus()}
        >
          Custom Template
        </button>
        <div className={styles.signatureMenu}>
          <button
            className={styles.exportButton}
            type="button"
            disabled={loadingDetails}
            onClick={() => window.print()}
          >
            Export PDF
          </button>
          <button
            className={styles.exportMenuTrigger}
            type="button"
            aria-label="Export options"
            aria-expanded={exportMenuOpen}
            onClick={() => setExportMenuOpen((open) => !open)}
          >
            ▾
          </button>
          {exportMenuOpen ? (
            <div className={styles.signatureMenuPanel} role="menu">
              <button
                type="button"
                role="menuitem"
                disabled={
                  !signatureLink ||
                  signatureStatus !== "COMPLETED" ||
                  exportingSignedPdf
                }
                onClick={() => void downloadSignedPdf()}
              >
                {exportingSignedPdf
                  ? "Preparing signed PDF…"
                  : "Export signed PDF"}
              </button>
              {exportSignedPdfError ? (
                <span className={styles.exportSignedPdfError} role="alert">
                  {exportSignedPdfError}
                </span>
              ) : null}
              <span>
                {signatureStatus === "COMPLETED"
                  ? "Signed copy available"
                  : "Sign first to enable signed PDF"}
              </span>
            </div>
          ) : null}
        </div>
        <div className={styles.signatureMenu}>
          <button
            className={styles.signatureButton}
            type="button"
            aria-describedby={!proposalSaved ? "signature-save-notice" : undefined}
            onClick={() => {
              if (!proposalSaved) {
                setSignatureSaveNotice(true);
                return;
              }
              setSignatureSaveNotice(false);
              setSignatureDialogOpen(true);
            }}
          >
            Signature{signatureStatus === "COMPLETED" ? " ✓" : ""}
          </button>
          <button
            className={styles.signatureMenuTrigger}
            type="button"
            aria-label="Signature options"
            aria-expanded={signatureMenuOpen}
            onClick={() => setSignatureMenuOpen((open) => !open)}
          >
            ▾
          </button>
          {signatureMenuOpen ? (
            <div className={styles.signatureMenuPanel} role="menu">
              <button
                type="button"
                role="menuitem"
                disabled={!signatureLink}
                onClick={() => {
                  setSignatureMenuOpen(false);
                  setSignatureLinkCopied(false);
                  setSignatureLinkDialogOpen(true);
                }}
              >
                Send Signature Link
              </button>
              <button
                type="button"
                role="menuitem"
                disabled={!signatureLink || syncingPdf}
                onClick={() => {
                  setSignatureMenuOpen(false);
                  void syncSignatureDocument();
                }}
              >
                {syncingPdf ? "Syncing PDF…" : "Sync PDF to client"}
              </button>
              {signatureLink ? (
                <span>
                  {signatureStatus === "COMPLETED" ? "Signed" : "Link ready"}
                </span>
              ) : (
                <span>Sign first to create a link</span>
              )}
            </div>
          ) : null}
        </div>
        {!proposalSaved ? (
          <span
            id="signature-save-notice"
            className={styles.signatureSaveNotice}
            role={signatureSaveNotice ? "alert" : "status"}
          >
            {signatureMessage("PROPOSAL_SAVE_REQUIRED")}
          </span>
        ) : null}
      </div>
    </>
  );

  return (
    <ApplicationShell
      active="projects"
      organizationName="SignFlow"
      organizationRole={access === "MEMBER" ? (roleLabel ?? "member") : "read only"}
      breadcrumb={["Projects", projectName, "Proposal"]}
      access={access}
      accountIdentity={accountIdentity}
      signInNext={`/projects/${projectId}/proposal`}
      topbarContent={header}
    >
      <main className={styles.page} style={accentStyle}>
        <div className={styles.titleRow}>
          <div>
            <h1>Proposal Editor</h1>
            <p>
              {projectName} · {concepts.length} selected mockup
              {concepts.length === 1 ? "" : "s"}
            </p>
          </div>
          <button
            className={styles.textButton}
            type="button"
            onClick={() => router.push(projectStageHref(projectId, "details"))}
          >
            Project workspace
          </button>
        </div>

        <div className={styles.editorGrid}>
          <aside className={styles.controls} aria-label="Proposal Controls">
            <div className={styles.controlHeader}>
              <strong>Proposal Controls</strong>
            </div>

            <section className={styles.controlBlock}>
              <div className={styles.segmented}>
                <button
                  type="button"
                  className={draft.companyLogo ? styles.segmentActive : ""}
                  onClick={() =>
                    patchDraft({ companyLogo: !draft.companyLogo })
                  }
                >
                  Company logo
                </button>
                <button
                  type="button"
                  className={draft.companyTitle ? styles.segmentActive : ""}
                  onClick={() =>
                    patchDraft({ companyTitle: !draft.companyTitle })
                  }
                >
                  Company title
                </button>
              </div>
              <div className={styles.logoChoices}>
                {logoOptions.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className={
                      draft.companyLogoChoice === option.key
                        ? styles.logoChoiceActive
                        : styles.logoChoice
                    }
                    onClick={() =>
                      patchDraft({ companyLogoChoice: option.key })
                    }
                  >
                    <span className={styles.logoThumb}>
                      {option.concept?.artworkUrl ? (
                        <FaceColoredLogo
                          source={option.concept.artworkUrl}
                          faceColor={faceColorForConcept(option.concept)}
                          alt={option.label}
                        />
                      ) : (
                        <span className={styles.logoThumbPlaceholder}>
                          {option.key === "none" ? "No artwork" : projectName}
                        </span>
                      )}
                    </span>
                    {draft.companyLogoChoice === option.key ? (
                      <span className={styles.choiceCheck} aria-hidden="true">
                        ✓
                      </span>
                    ) : null}
                    <small>
                      {option.concept?.signType ??
                        (option.key === "none"
                          ? "No artwork"
                          : "Company title")}
                    </small>
                  </button>
                ))}
              </div>
            </section>

            <section className={styles.controlBlock}>
              <label className={styles.label} htmlFor="proposal-accent">
                PDF accent color
              </label>
              <div className={styles.accentRow}>
                <input
                  ref={accentRef}
                  id="proposal-accent"
                  type="color"
                  value={draft.accentColor}
                  onChange={(event) =>
                    patchDraft({ accentColor: event.target.value })
                  }
                />
                <input
                  aria-label="PDF accent color hex"
                  value={draft.accentColor}
                  onChange={(event) =>
                    patchDraft({ accentColor: event.target.value })
                  }
                />
              </div>
            </section>

            <section className={styles.mapCard}>
              <strong>Project Maps</strong>
              <p className={styles.cardIntro}>
                Include a saved project map in the standard proposal.
              </p>
              <div className={styles.mapCardInner}>
                <div className={styles.mapToggleRow}>
                  <div className={styles.mapToggleCopy}>
                    <strong>Include site map page</strong>
                    <small>
                      Add one project page after the cover in the standard
                      proposal PDF
                    </small>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={draft.includeMaps}
                    aria-label="Include site map page"
                    className={
                      draft.includeMaps ? styles.switchOn : styles.switch
                    }
                    onClick={() =>
                      patchDraft({ includeMaps: !draft.includeMaps })
                    }
                  >
                    <span />
                  </button>
                </div>
                <div className={styles.mapSelectedRow}>
                  <span>Selected project map</span>
                  <button
                    type="button"
                    className={styles.linkButton}
                    onClick={() =>
                      router.push(projectStageHref(projectId, "details"))
                    }
                  >
                    Manage maps
                  </button>
                </div>
                <p className={styles.hint}>
                  {mapSurface.kind === "IMAGE" && selectedMap
                    ? `Using ${selectedMap.label}.`
                    : mapSurface.kind === "GOOGLE"
                      ? "Using the project address for the satellite map page."
                      : "No saved project map is available for this proposal."}
                </p>
              </div>
            </section>

            {concepts.map((concept, conceptIndex) => {
              const config = conceptConfig(concept.id);
              const configId = `concept-${conceptIndex}`;
              return (
              <section className={styles.conceptCard} key={concept.id}>
                <div className={styles.conceptHeader}>
                  <div>
                    <strong>{concept.label}</strong>
                    <span>{detailsFor(concept)?.signType ?? concept.signType}</span>
                    <span>{dimensionsLabelFor(concept)}</span>
                  </div>
                  <button
                    type="button"
                    className={styles.editButton}
                    aria-label={`Edit ${concept.label}`}
                  >
                    ✎
                  </button>
                </div>
                <label className={styles.label} htmlFor={`proposal-concept-label-${configId}`}>
                  Linked map labels
                </label>
                <select
                  id={`proposal-concept-label-${configId}`}
                  value={config.mapLabel}
                  onChange={(event) =>
                    patchConcept(concept.id, { mapLabel: event.target.value })
                  }
                >
                  <option>No linked map label</option>
                  {projectMaps.map((map) => (
                    <option key={map.id} value={map.label}>
                      {map.label}
                    </option>
                  ))}
                </select>
                <p className={styles.hint}>
                  Uses saved project-map labels to prefix this mockup page in the
                  standard proposal.
                </p>

                <p className={styles.label}>Images to include</p>
                <div className={styles.imageChoices}>
                  {(
                    [
                      ["before", "Before", concept.beforeUrl],
                      ["day", "Day", concept.dayUrl],
                      ["night", "Night", concept.nightUrl],
                    ] as const
                  ).map(([key, label, url]) => (
                    <button
                      key={key}
                      type="button"
                      className={
                        config.images[key]
                          ? styles.imageChoiceActive
                          : styles.imageChoice
                      }
                      onClick={() =>
                        patchConcept(concept.id, {
                          images: { ...config.images, [key]: !config.images[key] },
                        })
                      }
                    >
                      <span className={styles.imageThumb}>
                        {url ? (
                          <img src={url} alt={`${concept.label} ${label} preview`} />
                        ) : (
                          <span className={styles.imageThumbPlaceholder}>
                            {label}
                          </span>
                        )}
                      </span>
                      {config.images[key] ? (
                        <span className={styles.choiceCheck} aria-hidden="true">
                          ✓
                        </span>
                      ) : null}
                      <small>{label}</small>
                    </button>
                  ))}
                </div>

                <p className={styles.label}>Sign specifications to include</p>
                <div className={styles.specList}>
                  <ToggleRow
                    label="Measurement diagram"
                    description="Front-view dimension artwork from the mockup specs."
                    checked={config.specs.measurement}
                    onChange={(next) =>
                      patchConcept(concept.id, {
                        specs: { ...config.specs, measurement: next },
                      })
                    }
                  />
                  <ToggleRow
                    label="Cross-section detail"
                    description="Section detail diagram from the mockup specs."
                    checked={config.specs.crossSection}
                    onChange={(next) =>
                      patchConcept(concept.id, {
                        specs: { ...config.specs, crossSection: next },
                      })
                    }
                  />
                  <ToggleRow
                    label="Per-element dimensions"
                    description="Element-by-element size breakdown."
                    checked={config.specs.perElementDimensions}
                    onChange={(next) =>
                      patchConcept(concept.id, {
                        specs: { ...config.specs, perElementDimensions: next },
                      })
                    }
                  />
                  <ToggleRow
                    label="Colors"
                    description="Color callouts in the spec list."
                    checked={config.specs.colors}
                    onChange={(next) =>
                      patchConcept(concept.id, {
                        specs: { ...config.specs, colors: next },
                      })
                    }
                  />
                  <ToggleRow
                    label="Options"
                    description="Additional sign config values."
                    checked={config.specs.options}
                    onChange={(next) =>
                      patchConcept(concept.id, {
                        specs: { ...config.specs, options: next },
                      })
                    }
                  />
                  <ToggleRow
                    label="Sign elements"
                    description="Named text lines / composition elements."
                    checked={config.specs.signElements}
                    onChange={(next) =>
                      patchConcept(concept.id, {
                        specs: { ...config.specs, signElements: next },
                      })
                    }
                  />
                </div>
              </section>
              );
            })}

            <section className={styles.conceptCard}>
              <div className={styles.conceptHeader}>
                <div>
                  <strong>Proposal settings</strong>
                  <span>Pricing, payment and terms</span>
                </div>
              </div>
              <p className={styles.label}>Pricing details</p>
              {pricingSheet && draft.pricing.include ? (
                <p className={styles.hint}>
                  {activeConcept?.label} · Budgetary estimate {formatProposalMoney(pricingSheet.totalCents)}
                </p>
              ) : null}
              <div className={styles.pricingCard}>
                <ToggleRow
                  label="Include pricing page"
                  description="Show per-option totals and grand total."
                  checked={draft.pricing.include}
                  onChange={(next) =>
                    patchDraft({ pricing: { ...draft.pricing, include: next } })
                  }
                />
              </div>

              <p className={styles.label}>Payment &amp; terms</p>
              <div className={styles.paymentRow}>
                <label>
                  <span>Deposit %</span>
                  <div className={styles.percentInput}>
                    <input
                      inputMode="numeric"
                      value={draft.payment.depositPercent}
                      onChange={(event) => {
                        const depositPercent = event.target.value;
                        patchDraft({
                          payment: {
                            depositPercent,
                            balancePercent: complementPercent(depositPercent),
                          },
                        });
                      }}
                    />
                    <span aria-hidden="true">%</span>
                  </div>
                </label>
                <label>
                  <span>Balance %</span>
                  <div className={styles.percentInput}>
                    <input
                      inputMode="numeric"
                      value={draft.payment.balancePercent}
                      onChange={(event) => {
                        const balancePercent = event.target.value;
                        patchDraft({
                          payment: {
                            depositPercent: complementPercent(balancePercent),
                            balancePercent,
                          },
                        });
                      }}
                    />
                    <span aria-hidden="true">%</span>
                  </div>
                </label>
              </div>

              <label className={styles.label} htmlFor="proposal-notes">
                Notes / terms
              </label>
              <textarea
                id="proposal-notes"
                rows={3}
                value={draft.notes}
                placeholder="Payment terms, production lead time, exclusions…"
                onChange={(event) => patchDraft({ notes: event.target.value })}
              />
            </section>

            <section className={styles.saveBlock}>
              <button
                className={styles.saveButton}
                type="button"
                disabled={saveState === "PUBLISHING"}
                onClick={() => void saveProposal()}
              >
                {saveState === "PUBLISHING"
                  ? "Saving…"
                  : saveState === "PUBLISHED"
                    ? "Save again"
                    : "Save proposal"}
              </button>
              <div className={styles.saveStatus} aria-live="polite">
                {saveState === "PUBLISHED"
                  ? `✓ Proposal saved · status: ${statusLabel}`
                  : saveState === "PUBLISHING"
                    ? "Saving proposal…"
                    : saveState === "ERROR"
                      ? "Save failed"
                      : saveState === "SAVING"
                        ? "Saving draft…"
                        : "✓ Draft saved"}
              </div>
              {saveError ? (
                <p className={styles.saveErrorMessage} role="alert">
                  {saveError}
                </p>
              ) : null}
            </section>
          </aside>

          <section
            className={styles.preview}
            aria-label="Proposal preview"
            ref={proposalPreviewRef}
            aria-busy={loadingDetails}
          >
            <div className={styles.previewToolbar}>
              <span>−</span>
              <strong>100%</strong>
              <span>+</span>
              <span aria-hidden="true">↻ Reset</span>
            </div>

            <article className={styles.paper} data-proposal-page="">
              <div className={styles.cover}>
                <h2 className={styles.coverLogo}>{projectName}</h2>
                <div className={styles.accentLine} />
                <p className={styles.coverKicker}>SIGN PROPOSAL</p>
                {logoConcept ? (
                  <div className={styles.clientLogo}>
                    {logoConcept.artworkUrl ? (
                      <FaceColoredLogo
                        source={logoConcept.artworkUrl}
                        faceColor={faceColorForConcept(logoConcept)}
                        alt="Company logo"
                      />
                    ) : (
                      <span>{projectName}</span>
                    )}
                  </div>
                ) : null}
                <p className={styles.smallLabel}>Prepared for:</p>
                <p className={styles.preparedFor}>{projectName}</p>
                {address ? <p className={styles.address}>{address}</p> : null}
                <p className={styles.date}>
                  Date: {new Date().toLocaleDateString("en-US")}
                </p>
                <div className={styles.accentLine} />
                <footer className={styles.paperFooterLine}>
                  <span>{COMPANY_FOOTER.shortContact}</span>
                  <span>
                    Page {pageNumber("cover")} of {totalPages}
                  </span>
                </footer>
              </div>
            </article>

            <article className={styles.paper} data-proposal-page="">
              <div className={styles.reportPage}>
                <p className={styles.reportKicker}>01 · EXECUTIVE SUMMARY</p>
                <h2>Executive Summary</h2>
                <p className={styles.reportLead}>
                  {projectName} is a single-site signage package based on the
                  selected mockup, saved site context and the specifications
                  included in this proposal.
                </p>
                <p>
                  Signflow turns the approved artwork into a clear fabrication
                  package: selected visual views, a front-view measurement
                  reference, construction detail and a transparent investment
                  summary. The goal is to reduce back-and-forth before
                  production and give the owner one document to review, approve
                  and hand to the installation team.
                </p>
                <div className={styles.reportCallout}>
                  <strong>Selected concept</strong>
                  <span>
                    {activeConcept?.label ?? "Concept"} · {dimensionsLabel} ·{" "}
                    {activeSignType ?? "Sign type to be confirmed"}
                  </span>
                </div>
                <h3>Needs &amp; Challenges</h3>
                <div className={styles.reportCards}>
                  <div>
                    <strong>Location fit</strong>
                    <p>
                      {siteAddress ||
                        address ||
                        "Project address to be confirmed"}
                      {selectedMap?.label ? ` · ${selectedMap.label}` : ""}
                    </p>
                  </div>
                  <div>
                    <strong>Fabrication clarity</strong>
                    <p>
                      {selectedSpecLabels.length
                        ? selectedSpecLabels.join(", ")
                        : "Specification set to be confirmed"}
                    </p>
                  </div>
                </div>
                <footer className={styles.paperFooterLine}>
                  <span>{COMPANY_FOOTER.shortContact}</span>
                  <span>
                    Page {pageNumber("summary")} of {totalPages}
                  </span>
                </footer>
              </div>
            </article>

            <article className={styles.paper} data-proposal-page="">
              <div className={styles.reportPage}>
                <p className={styles.reportKicker}>
                  02 · PROPOSED SOLUTION &amp; SCOPE
                </p>
                <h2>Proposed Solution &amp; Scope</h2>
                <p className={styles.reportLead}>
                  {activeConcept?.signName ?? "Selected sign"} will be
                  documented as a {activeSignType ?? "channel-letter"}{" "}
                  package using the artwork and configuration shown in the
                  concept section.
                </p>
                <h3>Deliverables</h3>
                <ol className={styles.numberedList}>
                  <li>
                    Approved artwork and selected before / day / night views.
                  </li>
                  <li>
                    Front-view dimension reference
                    {draft.specs.measurement
                      ? " included"
                      : " available on request"}
                    .
                  </li>
                  <li>
                    Cross-section detail with face, return, illumination and
                    mounting notes
                    {draft.specs.crossSection
                      ? " included"
                      : " available on request"}
                    .
                  </li>
                  <li>
                    Configuration summary: face color{" "}
                    {activeConcept?.faceColor ?? "—"},
                    {activeConcept?.raceway ? "raceway" : "flush mount"},{" "}
                    {draft.specs.colors ? "colors shown" : "colors on request"}.
                  </li>
                  <li>
                    Site placement reference tied to the saved project map.
                  </li>
                </ol>
                <h3>Implementation Timeline</h3>
                <div className={styles.phaseGrid}>
                  <div>
                    <strong>Phase 1</strong>
                    <span>
                      Confirm location, artwork and specification set.
                    </span>
                  </div>
                  <div>
                    <strong>Phase 2</strong>
                    <span>
                      Finalize artwork, dimensions and fabrication notes.
                    </span>
                  </div>
                  <div>
                    <strong>Phase 3</strong>
                    <span>Approve investment and release for production.</span>
                  </div>
                  <div>
                    <strong>Phase 4</strong>
                    <span>
                      Hand over documents for installation coordination.
                    </span>
                  </div>
                </div>
                <footer className={styles.paperFooterLine}>
                  <span>{COMPANY_FOOTER.shortContact}</span>
                  <span>
                    Page {pageNumber("solution")} of {totalPages}
                  </span>
                </footer>
              </div>
            </article>

            <article className={styles.paper} data-proposal-page="">
              <div className={styles.reportPage}>
                <p className={styles.reportKicker}>03 · QUALIFICATIONS</p>
                <h2>Why Signflow</h2>
                <p className={styles.reportLead}>
                  This proposal is built from the project&apos;s own artwork,
                  map and sign configuration rather than a generic catalog
                  quote.
                </p>
                <div className={styles.reportCards}>
                  <div>
                    <strong>Visual sign-off</strong>
                    <p>
                      Before / day / night views keep owners, designers and
                      installers aligned on the same artwork.
                    </p>
                  </div>
                  <div>
                    <strong>Specification-linked</strong>
                    <p>
                      Dimensions and construction details stay tied to the
                      selected mockup instead of a separate spreadsheet.
                    </p>
                  </div>
                  <div>
                    <strong>Code-aware reference</strong>
                    <p>
                      Local sign-code context is kept as a review reference and
                      must be confirmed with the authority having jurisdiction.
                    </p>
                  </div>
                </div>
                <h3>Representative Engagement</h3>
                <p>
                  A typical engagement starts with a single-location channel
                  letter program, verifies the artwork against the saved site,
                  and delivers a reviewed specification package for fabrication
                  and installation. Results depend on site conditions and the
                  adopted local code.
                </p>
                <footer className={styles.paperFooterLine}>
                  <span>{COMPANY_FOOTER.shortContact}</span>
                  <span>
                    Page {pageNumber("proof")} of {totalPages}
                  </span>
                </footer>
              </div>
            </article>

            {includeMapPage ? (
              <article className={styles.paper} data-proposal-page="">
                <div className={styles.conceptPage}>
                  <p className={styles.conceptKicker}>PROJECT DETAILS</p>
                  <h3>{projectName}</h3>
                  <p className={styles.pdfSectionLabel}>SITE MAP</p>
                  <div className={styles.conceptColumns}>
                    <figure className={styles.projectMapFigure}>
                      <div className={styles.projectMapSurface}>
                        {mapSurface.kind === "IMAGE" ? (
                          <img
                            src={mapSurface.src}
                            alt={selectedMap?.label ?? "Project map"}
                            onError={() => {
                              const failedId = selectedMap?.id;
                              if (!failedId) return;
                              setFailedMapIds((current) =>
                                current.includes(failedId)
                                  ? current
                                  : [...current, failedId],
                              );
                            }}
                          />
                        ) : mapSurface.kind === "GOOGLE" ? (
                          <iframe
                            className={styles.projectMapFrame}
                            title={`Satellite map for ${projectName}`}
                            src={mapSurface.src}
                            loading="eager"
                            referrerPolicy="no-referrer-when-downgrade"
                            allowFullScreen
                          />
                        ) : (
                          <div className={styles.projectMapEmpty}>
                            <strong>No saved project map is available.</strong>
                            <span>
                              Add a project address or upload a floor plan in
                              Project workspace to show the site map here.
                            </span>
                          </div>
                        )}
                        {mapPins.length > 0 ? (
                          <div
                            className={styles.projectMapPins}
                            aria-hidden="true"
                          >
                            {mapPins.map((pin) => (
                              <span
                                key={pin.id}
                                className={styles.projectMapPin}
                                style={{
                                  left: `${pin.xPercent}%`,
                                  top: `${pin.yPercent}%`,
                                }}
                              >
                                <SignPinIcon
                                  className="sign-map-pin-marker"
                                  color={pin.color}
                                  label={pin.label}
                                  shape={pin.shape}
                                  border={pin.border}
                                />
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <figcaption>
                        {mapSurface.kind === "IMAGE" && selectedMap
                          ? selectedMap.label
                          : mapSurface.kind === "GOOGLE"
                            ? "Satellite · project address"
                            : "Saved project map"}
                      </figcaption>
                    </figure>
                    <aside className={styles.designDetails}>
                      <p>Project Details</p>
                      <dl>
                        <dt>ADDRESS</dt>
                        <dd>{siteAddress || address || "No address added."}</dd>
                        <dt>CONTACT</dt>
                        <dd>
                          {asText(contact.name) || "No contact added."}
                          {asText(contact.email)
                            ? ` · ${asText(contact.email)}`
                            : ""}
                        </dd>
                        <dt>SURVEYORS</dt>
                        <dd>
                          {surveyorCount > 0
                            ? `${surveyorCount} assigned`
                            : "No surveyors assigned."}
                        </dd>
                        <dt>NOTES</dt>
                        <dd>{asText(project?.notes) || "No notes added."}</dd>
                        <dt>CREATED</dt>
                        <dd>{projectField(project, "createdAt") || "—"}</dd>
                        <dt>LAST UPDATED</dt>
                        <dd>{projectField(project, "updatedAt") || "—"}</dd>
                      </dl>
                    </aside>
                  </div>
                  <footer className={styles.paperFooterLine}>
                    <span>{COMPANY_FOOTER.shortContact}</span>
                    <span>
                      Page {pageNumber("map")} of {totalPages}
                    </span>
                  </footer>
                </div>
              </article>
            ) : null}

            {conceptSheets.map(({ concept, config, details, key, first }) => {
              const diagrams = specDiagramsFor(concept, details);
              return (
                <article className={styles.paper} data-proposal-page="" key={key}>
              <div className={styles.conceptPage}>
                <p className={styles.conceptKicker}>
                  {concept.label}
                </p>
                <h3>{concept.signName}</h3>
                {first ? <>
                <p className={styles.pdfSectionLabel}>LINKED MAP LABELS</p>
                <p className={styles.pdfMapLabel}>
                  {config.mapLabel === "No linked map label"
                    ? (selectedMap?.label ?? config.mapLabel)
                    : config.mapLabel}
                </p>
                <p className={styles.pdfSectionLabel}>IMAGES TO INCLUDE</p>
                <div className={styles.conceptColumns}>
                  <div className={styles.images}>
                    {config.images.before && concept.beforeUrl ? (
                      <figure>
                        <figcaption>Before</figcaption>
                        <img
                          src={concept.beforeUrl}
                          alt="Before mockup"
                        />
                      </figure>
                    ) : null}
                    {config.images.day && concept.dayUrl ? (
                      <figure>
                        <figcaption>Day View</figcaption>
                        <img src={concept.dayUrl} alt="Day mockup" />
                      </figure>
                    ) : null}
                    {config.images.night && concept.nightUrl ? (
                      <figure>
                        <figcaption>Night View</figcaption>
                        <img src={concept.nightUrl} alt="Night mockup" />
                      </figure>
                    ) : null}
                  </div>
                  <aside className={styles.designDetails}>
                    <p>Design Details</p>
                    <dl>
                      <dt>SIGN TYPE</dt>
                      <dd>{details?.signType ?? concept.signType}</dd>
                      <dt>ILLUMINATION</dt>
                      <dd>{details?.illumination ?? concept.illumination ?? "—"}</dd>
                      {config.specs.options ? (
                        <>
                          <dt>MOUNTING</dt>
                          <dd>
                            {details?.mounting ?? (concept.raceway ? "Raceway" : "Flush")}
                          </dd>
                        </>
                      ) : null}
                      {config.specs.colors ? (
                        <>
                          <dt>COLORS</dt>
                          <dd>{concept.faceColor ?? "—"}</dd>
                        </>
                      ) : null}
                      {config.specs.signElements ? (
                        <>
                          <dt>DIMENSIONS</dt>
                          <dd>{dimensionsLabelFor(concept, details)}</dd>
                          <dt>MATERIALS</dt>
                          <dd>{details?.faceMaterial ?? concept.faceMaterial ?? "—"}</dd>
                        </>
                      ) : null}
                    </dl>
                  </aside>
                </div>
                </> : config.specs.signElements ? (
                  <p className={styles.pdfMapLabel}>{dimensionsLabelFor(concept, details)}</p>
                ) : null}
                <p className={styles.pdfSectionLabel}>
                  SIGN SPECIFICATIONS TO INCLUDE
                </p>
                <ul className={styles.pdfSpecList}>
                  {specItemsFor(config).map((item) => (
                    <li key={item.label}>
                      <span
                        aria-hidden="true"
                        className={
                          item.checked
                            ? styles.specChecked
                            : styles.specUnchecked
                        }
                      >
                        {item.checked ? "✓" : "✗"}
                      </span>
                      <div className={styles.specItemBody}>
                        <span className={styles.specItemLabel}>
                          {item.label}
                        </span>
                        {item.checked &&
                        item.label === "Measurement diagram" ? (
                          <div className={styles.specInlineDiagram}>
                            {diagrams.map(({ id, props }) => (
                              <ProposalFrontView key={id} {...props} />
                            ))}
                          </div>
                        ) : null}
                        {item.checked &&
                        item.label === "Cross-section detail" ? (
                          <div className={styles.specInlineSectionDiagram}>
                            {diagrams.map(({ id, props }) => (
                              <ProposalSectionView key={id} {...props} />
                            ))}
                          </div>
                        ) : null}
                        {item.checked &&
                        item.label === "Per-element dimensions" &&
                        details ? (
                          <div className={styles.specInlineTable}>
                            <div className={styles.specTableRowHead}>
                              <span>ELEMENT</span>
                              <span>WIDTH</span>
                              <span>HEIGHT</span>
                            </div>
                            {details.elements?.map((element) => (
                              <div
                                className={styles.specTableRow}
                                key={element.id}
                              >
                                <span>{element.label}</span>
                                <span>
                                  {formatProposalDimension(
                                    element.widthInches,
                                  )}
                                </span>
                                <span>
                                  {formatProposalDimension(
                                    element.heightInches,
                                  )}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : null}
                        {item.checked &&
                        item.label === "Colors" &&
                        details ? (
                          <div className={styles.specInlineColors}>
                            {(
                              [
                                [
                                  "Face Color",
                                  details.colors?.face,
                                ],
                                [
                                  "Return Color",
                                  details.colors?.return,
                                ],
                                ["LED Color", details.colors?.led],
                              ] as const
                            ).map(([label, value]) => (
                              <div key={label}>
                                <span
                                  className={styles.specColorSwatch}
                                  style={{ background: value ?? "transparent" }}
                                />
                                <span>{label}</span>
                                <small>
                                  {value
                                    ? value.toUpperCase()
                                    : "Not specified"}
                                </small>
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
                <footer className={styles.paperFooterLine}>
                  <span>{COMPANY_FOOTER.shortContact}</span>
                  <span>
                    Page {pageNumber(key)} of {totalPages}
                  </span>
                </footer>
              </div>
            </article>
              );
            })}

            {draft.pricing.include ? (
              <article className={styles.paper} data-proposal-page="">
                <div className={styles.reportPage}>
                  <p className={styles.pdfSectionLabel}>Pricing details</p>
                  {pricingSheet ? (
                    <div className={styles.pricingBreakdown}>
                      <h2>Pricing breakdown</h2>
                      <p className={styles.pricingFinePrint}>
                        {activeConcept?.label} · Budgetary estimate
                      </p>
                      <dl>
                        {pricingSheet.rows.map(([label, cents]) => (
                          <div
                            className={styles.pricingBreakdownRow}
                            key={label}
                          >
                            <dt>{label}</dt>
                            <dd>{formatProposalMoney(cents)}</dd>
                          </div>
                        ))}
                        <div className={styles.pricingBreakdownRow}>
                          <dt>Subtotal</dt>
                          <dd>
                            {formatProposalMoney(pricingSheet.subtotalCents)}
                          </dd>
                        </div>
                      </dl>
                      <div className={styles.pricingBreakdownTotal}>
                        <strong>Estimated total</strong>
                        <strong>
                          {formatProposalMoney(pricingSheet.totalCents)}
                        </strong>
                      </div>
                      <p className={styles.pricingFinePrint}>
                        Each artwork is priced as one fabrication unit.
                      </p>
                      <p className={styles.pricingFinePrint}>
                        Excludes Tax, Permit, Travel, Site-specific installation
                        conditions.
                      </p>
                    </div>
                  ) : (
                    <div className={styles.pricingEmpty}>
                      <strong>Pricing details unavailable</strong>
                      <span>
                        Calculate a price estimate in the proposal card to
                        include pricing details here.
                      </span>
                    </div>
                  )}
                  <footer className={styles.paperFooterLine}>
                    <span>{COMPANY_FOOTER.shortContact}</span>
                    <span>
                      Page {pageNumber("pricing")} of {totalPages}
                    </span>
                  </footer>
                </div>
              </article>
            ) : null}

            <article className={styles.paper} data-proposal-page="">
              <div className={styles.reportPage}>
                <p className={styles.reportKicker}>
                  08 · TERMS &amp; NEXT STEPS
                </p>
                <h2>Terms &amp; Next Steps</h2>
                <p className={styles.reportLead}>
                  Review, approve and release the selected scope for
                  fabrication. This proposal remains valid for 30 days from the
                  date on the cover page.
                </p>
                <div className={styles.termsGrid}>
                  <div>
                    <strong>Payment</strong>
                    <p>
                      {draft.payment.depositPercent}% deposit to begin ·{" "}
                      {draft.payment.balancePercent}% balance before delivery.
                    </p>
                  </div>
                  <div>
                    <strong>Confidentiality</strong>
                    <p>
                      Artwork, pricing and project information are shared only
                      for this proposal.
                    </p>
                  </div>
                  <div>
                    <strong>Acceptance</strong>
                    <p>
                      Approval confirms the selected concept, specifications and
                      investment shown above.
                    </p>
                  </div>
                </div>
                {draft.notes ? (
                  <div className={styles.termsNotes}>
                    <strong>Notes / terms</strong>
                    <p>{draft.notes}</p>
                  </div>
                ) : null}
                <div className={styles.signatureGrid}>
                  <div>
                    {clientSignature?.dataUrl ? (
                      <img
                        key={`${clientSignature.signedAt}-${clientSignature.dataUrl.slice(-24)}`}
                        className={styles.sellerSignatureImage}
                        src={clientSignature.dataUrl}
                        alt={`${clientSignature.signerName || "Client"} signature`}
                        data-client-signature-preview="true"
                      />
                    ) : null}
                    <div className={styles.signatureLine} aria-hidden="true" />
                    <span>Client signature</span>
                    <small data-client-signature-date="true">
                      {clientSignature?.signedAt
                        ? `Date ${formatSignatureDate(clientSignature.signedAt)}`
                        : "Date"}
                    </small>
                  </div>
                  <div>
                    {sellerSignature?.dataUrl ? (
                      <img
                        key={`${sellerSignature.signedAt}-${sellerSignature.dataUrl.slice(-24)}`}
                        className={styles.sellerSignatureImage}
                        src={sellerSignature.dataUrl}
                        alt={`${sellerSignature.signerName || "Signflow"} signature`}
                      />
                    ) : null}
                    <div className={styles.signatureLine} aria-hidden="true" />
                    <span>
                      {sellerSignature?.signerName || "Signflow authorization"}
                    </span>
                    <small>
                      {sellerSignatureDate
                        ? `Date ${sellerSignatureDate}`
                        : "Date"}
                    </small>
                  </div>
                </div>
                <footer className={styles.paperFooterLine}>
                  <span>{COMPANY_FOOTER.shortContact}</span>
                  <span>
                    Page {pageNumber("terms")} of {totalPages}
                  </span>
                </footer>
              </div>
            </article>
          </section>
        </div>
      </main>
      <SignatureDialog
        open={signatureDialogOpen}
        projectName={projectName}
        busy={signatureBusy}
        error={signatureError}
        onClose={() => {
          setSignatureDialogOpen(false);
          setSignatureError(null);
        }}
        onSubmit={(input) => void submitSellerSignature(input)}
      />
      <SignatureLinkDialog
        open={signatureLinkDialogOpen}
        link={signatureLink}
        copied={signatureLinkCopied}
        onCopy={() => void copySignatureLink()}
        onClose={() => setSignatureLinkDialogOpen(false)}
      />
    </ApplicationShell>
  );
}

function dataUrlToFile(dataUrl: string, fileName: string): File {
  const [header, encoded] = dataUrl.split(",", 2);
  const mime = header?.match(/^data:([^;]+)/)?.[1] ?? "image/png";
  const binary = atob(encoded ?? "");
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new File([bytes], fileName, { type: mime });
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: Readonly<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}>) {
  return (
    <div className={styles.toggleRow}>
      <div>
        <strong>{label}</strong>
        <small>{description}</small>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={checked ? styles.switchOn : styles.switch}
        onClick={() => onChange(!checked)}
      >
        <span />
      </button>
    </div>
  );
}
