"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import {
  createManualProjectIntentKey,
  manualProjectInput,
  ProjectCreationError,
  ProjectMapAssetUploadError,
  submitProjectCreation,
  uploadProjectMapAsset,
  type ProjectCapabilityInput,
} from "../../../src/lib/projects/project-client";
import { ApplicationShell } from "../../application-shell";
import {
  ensureStartingSign,
  SignMapEditor,
  type DraftMap,
  type DraftSign,
} from "../sign-map-editor";
import type { ProjectMapLocation } from "../project-map-model";
import type { WorkspaceAccess } from "../../../src/lib/auth/workspace-access";
import type { AccountIdentity } from "../../../src/lib/auth/account-presentation";
import { projectCreationFailureMessage } from "./project-creation-feedback";
import { ProjectDetailsFields } from "../project-details-fields";
import {
  parseUsProjectAddress,
  projectDetailsUpdateInput,
  validateProjectDetailsDraft,
  type ProjectDetailsDraft,
  type ProjectDetailsValidationErrors,
} from "../[projectId]/project-details-model";
import { loadSurveyorCandidates } from "../../../src/lib/surveyors/surveyor-candidates-client";
import type { SurveyorCandidate } from "../../../src/lib/surveyors/surveyor-candidates-client";
import type { DiscoveryArchiveOpportunity } from "../../../src/lib/opportunities/discovery-archive-model";
import { createProjectFromArchive } from "../../../src/lib/opportunities/archive-project-creation";
import { DiscoveryAdoptionError } from "../../../src/lib/opportunities/discovery-adoption";
import { OpportunityProjectReviewError } from "../../../src/lib/opportunities/opportunity-project-confirmation";
import { OpportunityConversionError } from "../../../src/lib/projects/opportunity-conversion";
import { opportunityProjectFields } from "./opportunity-project-fields";

const initialMaps: readonly DraftMap[] = [
  {
    id: "satellite",
    label: "Satellite map",
    type: "SATELLITE",
    imageUrl: null,
    file: null,
    assetHash: null,
  },
];
const initialSigns: readonly DraftSign[] = [];

const initialDetails: ProjectDetailsDraft = {
  clientName: "",
  address: "",
  latitude: null,
  longitude: null,
  contacts: [
    {
      key: "new-project-primary-contact",
      id: null,
      name: "",
      email: "",
      phone: "",
    },
  ],
  surveyorUserIds: [],
  notes: "",
};

export function NewProjectForm({
  access,
  accountIdentity,
  roleLabel,
  sourceOpportunity,
  sourceError,
  returnTo = "/projects/new",
}: Readonly<{
  access: WorkspaceAccess;
  accountIdentity: AccountIdentity | null;
  roleLabel?: string;
  sourceOpportunity?: DiscoveryArchiveOpportunity;
  sourceError?: string;
  returnTo?: string;
}>) {
  const [resolvedAccess, setResolvedAccess] = useState(access);
  const preview =
    resolvedAccess === "PUBLIC" || resolvedAccess === "SIGNED_IN_NO_WORKSPACE";
  const router = useRouter();
  const idempotencyKey = useRef(createManualProjectIntentKey());
  const [maps, setMaps] = useState(initialMaps);
  const [signs, setSigns] = useState(initialSigns);
  const [details, setDetails] = useState<ProjectDetailsDraft>(() =>
    sourceOpportunity
      ? {
          ...opportunityProjectFields(sourceOpportunity),
        }
      : initialDetails,
  );
  const [detailsErrors, setDetailsErrors] =
    useState<ProjectDetailsValidationErrors>({});
  const [roster, setRoster] = useState<readonly SurveyorCandidate[]>([]);
  const [rosterState, setRosterState] = useState<"LOADING" | "READY" | "ERROR">(
    "LOADING",
  );
  const [state, setState] = useState<
    "IDLE" | "SUBMITTING" | "ERROR" | "VALIDATION"
  >("IDLE");
  const [traceId, setTraceId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const parsedAddress = useMemo(
    () => parseUsProjectAddress(details.address),
    [details.address],
  );
  const location = useMemo<ProjectMapLocation>(
    () => ({
      addressLine1: parsedAddress?.addressLine1 ?? "",
      city: parsedAddress?.city ?? "",
      region: parsedAddress?.region ?? "",
      postalCode: parsedAddress?.postalCode ?? "",
      countryCode: "US",
      latitude: details.latitude,
      longitude: details.longitude,
    }),
    [details.latitude, details.longitude, parsedAddress],
  );

  useEffect(() => {
    if (preview) {
      setRosterState("READY");
      return;
    }
    setRosterState("LOADING");
    void loadSurveyorCandidates()
      .then((entries) => {
        setRoster(entries);
        setRosterState("READY");
      })
      .catch(() => setRosterState("ERROR"));
  }, [preview]);

  useEffect(() => {
    if (!parsedAddress) return;
    setSigns((current) => {
      const next = ensureStartingSign(
        current,
        "satellite",
        () => `sign-${crypto.randomUUID()}`,
      );
      if (next !== current)
        idempotencyKey.current = createManualProjectIntentKey();
      return next;
    });
  }, [parsedAddress]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sourceError) return;
    const form = event.currentTarget;
    if (preview) {
      router.push(
        resolvedAccess === "SIGNED_IN_NO_WORKSPACE"
          ? `/onboarding?next=${encodeURIComponent(returnTo)}`
          : `/login?next=${encodeURIComponent(returnTo)}`,
      );
      return;
    }
    const validation = validateProjectDetailsDraft(details);
    if (Object.keys(validation).length > 0) {
      setDetailsErrors(validation);
      setState("VALIDATION");
      requestAnimationFrame(() => {
        form.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      });
      return;
    }
    setState("SUBMITTING");
    setErrorMessage(null);
    let failureStage = "DETAILS";
    let createdProjectId: string | null = null;
    try {
      const projectDetails = projectDetailsUpdateInput(details, 1);
      failureStage = "MAP_UPLOAD";
      const persistedMaps = await Promise.all(
        maps.map(async (map): Promise<DraftMap> => {
          if (map.type === "SATELLITE" || map.assetHash) return map;
          if (!map.file) {
            throw new ProjectMapAssetUploadError(
              "MAP_ASSET_FILE_REQUIRED",
              null,
              0,
            );
          }
          const uploaded = await uploadProjectMapAsset(map.file);
          return { ...map, assetHash: uploaded.assetHash };
        }),
      );
      setMaps(persistedMaps);
      failureStage = "COMMAND_ASSEMBLY";
      const capability: ProjectCapabilityInput = {
        client: { name: projectDetails.clientName },
        project: {
          name: `${projectDetails.clientName}'s Project`,
          notes: projectDetails.notes,
        },
        site: projectDetails.site,
        contacts: projectDetails.contacts.map(
          ({ id: _id, ...contact }) => contact,
        ),
        maps: persistedMaps.map((map) => ({
          clientMapId: map.id,
          type: map.type,
          label: map.label,
          assetHash: map.assetHash,
        })),
        verticalPayload: {
          surveyorUserIds: projectDetails.surveyorUserIds,
          surveyorRosterIds: [],
          signs: signs.map((sign) => ({
            clientSignId: sign.id,
            name: sign.name,
            color: sign.color,
            pinShape: sign.shape,
            border: sign.border,
            pinLabel: sign.pinLabel,
            placements: Object.entries(sign.placements).map(
              ([clientMapId, point]) => ({
                clientMapId,
                x: point.x,
                y: point.y,
              }),
            ),
          })),
        },
      };
      failureStage = "API_REQUEST";
      const result = sourceOpportunity
        ? await createProjectFromArchive(sourceOpportunity, capability)
        : await submitProjectCreation(
            manualProjectInput(capability),
            idempotencyKey.current,
          );
      createdProjectId = result.projectId;
      setTraceId(result.traceId);
    } catch (error) {
      if (
        error instanceof DiscoveryAdoptionError ||
        error instanceof OpportunityProjectReviewError
      ) {
        setTraceId(error.traceId);
        if (error.status === 401) setResolvedAccess("PUBLIC");
        setErrorMessage(
          `Project was not created (${error.code}). Your entries are still here. Trace ${error.traceId ?? "unavailable"}.`,
        );
      }
      if (error instanceof OpportunityConversionError) {
        setErrorMessage(
          `Project was not created (${error.code}). Return to Discover to review its current status.`,
        );
      }
      if (error instanceof ProjectCreationError) {
        setTraceId(error.traceId);
        if (error.status === 401) {
          setResolvedAccess("PUBLIC");
          setErrorMessage(
            "Project was not saved. Sign in, then retry with the entries still shown here.",
          );
        } else if (error.status === 403) {
          setResolvedAccess("SIGNED_IN_NO_WORKSPACE");
          setErrorMessage(
            "Project was not saved. Create or join a workspace, then retry with the entries still shown here.",
          );
        } else {
          setErrorMessage(
            projectCreationFailureMessage(error.code, error.traceId),
          );
        }
      }
      if (error instanceof ProjectMapAssetUploadError) {
        setTraceId(error.traceId);
        if (error.status === 401) setResolvedAccess("PUBLIC");
        if (error.status === 403) setResolvedAccess("SIGNED_IN_NO_WORKSPACE");
        setErrorMessage(
          error.status === 403
            ? "The imported map was not saved. Create or join a workspace, then retry with the form still shown here."
            : `The imported map could not be saved (${error.code}). Your form and selected image are still here.`,
        );
      }
      if (
        !(error instanceof ProjectCreationError) &&
        !(error instanceof DiscoveryAdoptionError) &&
        !(error instanceof OpportunityProjectReviewError) &&
        !(error instanceof OpportunityConversionError) &&
        !(error instanceof ProjectMapAssetUploadError)
      ) {
        setTraceId(null);
        setErrorMessage(
          `Project was not created (PROJECT_CREATE_${failureStage}_UNEXPECTED). Your entries are still here. Please try again.`,
        );
      }
      setState("ERROR");
      return;
    }
    if (createdProjectId) router.push(`/projects/${createdProjectId}`);
  }

  return (
    <ApplicationShell
      active="projects"
      organizationName="SignFlow"
      organizationRole={preview ? "read only" : (roleLabel ?? "member")}
      breadcrumb={["Projects", "New project"]}
      access={resolvedAccess}
      accountIdentity={accountIdentity}
      signInNext={returnTo}
    >
      <main className="project-page new-project-page">
        <Link className="back-link" href="/projects">
          ← Back to Projects
        </Link>
        <header className="project-form-title">
          <h1>New Project</h1>
          <p>
            {sourceOpportunity
              ? "Review the Opportunity details and complete missing fields to create your Project."
              : "Create a new project to start capturing site surveys and generating mockups."}
          </p>
        </header>
        <form
          className="new-project-form"
          noValidate
          onSubmit={(event) => void submit(event)}
        >
          {sourceError ? (
            <p className="form-message error" role="alert">
              {sourceError}
            </p>
          ) : null}
          <section
            className="project-card new-project-details-card"
            aria-labelledby="project-details-title"
          >
            <div className="project-card-heading">
              <div>
                <h2 id="project-details-title">Project Details</h2>
              </div>
            </div>
            <ProjectDetailsFields
              idPrefix="new-project"
              draft={details}
              errors={detailsErrors}
              surveyors={roster}
              surveyorsState={rosterState}
              disabled={state === "SUBMITTING"}
              afterAddress={
                parsedAddress ? (
                  <SignMapEditor
                    maps={maps}
                    signs={signs}
                    onMapsChange={(next) => {
                      setMaps(next);
                      idempotencyKey.current = createManualProjectIntentKey();
                    }}
                    onSignsChange={(next) => {
                      setSigns(next);
                      idempotencyKey.current = createManualProjectIntentKey();
                    }}
                    satelliteLocation={location}
                  />
                ) : null
              }
              onChange={(next) => {
                setDetails(next);
                setDetailsErrors({});
                idempotencyKey.current = createManualProjectIntentKey();
              }}
            />
          </section>

          {state === "VALIDATION" ? (
            <p className="form-message error" role="alert">
              Complete the required Project fields. Focus moved to the first
              field that needs attention.
            </p>
          ) : null}
          {state === "ERROR" ? (
            <p className="form-message error" role="alert">
              {errorMessage ??
                `Project was not created. Your entries are still here. Trace ${traceId ?? "unavailable"}.`}
            </p>
          ) : null}
          <div className="project-form-actions">
            <Link className="button secondary" href="/projects">
              Cancel
            </Link>
            {preview ? (
              <Link
                className="button primary"
                href={
                  resolvedAccess === "SIGNED_IN_NO_WORKSPACE"
                    ? `/onboarding?next=${encodeURIComponent(returnTo)}`
                    : `/login?next=${encodeURIComponent(returnTo)}`
                }
              >
                {resolvedAccess === "SIGNED_IN_NO_WORKSPACE"
                  ? "Create workspace to save"
                  : "Sign in to create"}
              </Link>
            ) : (
              <button
                className="button primary"
                type="submit"
                disabled={state === "SUBMITTING" || Boolean(sourceError)}
              >
                {state === "SUBMITTING" ? "Creating…" : "Create Project"}
              </button>
            )}
          </div>
        </form>
      </main>
    </ApplicationShell>
  );
}
