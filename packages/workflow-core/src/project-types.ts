export type ProjectOrigin = "MANUAL" | "OPPORTUNITY_CONVERSION" | "CRM_IMPORT";

export type CreateProjectCommand = Readonly<{
  organizationId: string;
  actorUserId: string;
  idempotencyKey: string;
  traceId: string;
  origin: ProjectOrigin;
  originOpportunityId: string | null;
  externalImportRef: string | null;
  verticalKey: "SIGNAGE";
  client: Readonly<{ name: string }>;
  project: Readonly<{ name: string; notes: string }>;
  site: Readonly<{
    addressLine1: string;
    city: string;
    region: string;
    postalCode: string;
    countryCode: "US";
    latitude: number | null;
    longitude: number | null;
  }>;
  contacts: readonly Readonly<{
    name: string;
    email: string | null;
    phone: string | null;
    role: "PRIMARY" | "ADDITIONAL";
  }>[];
  maps: readonly Readonly<{
    clientMapId: string;
    type: "SATELLITE" | "FLOOR_PLAN" | "INTERIOR";
    label: string;
    assetHash: string | null;
  }>[];
  verticalPayload: unknown;
}>;

export type CreateProjectResult =
  | Readonly<{ status: "CREATED" | "REPLAYED"; projectId: string }>
  | Readonly<{
      status: "REJECTED";
      reason:
        | "ORIGIN_OPPORTUNITY_REQUIRED"
        | "EXTERNAL_IMPORT_REF_REQUIRED"
        | "IDEMPOTENCY_CONFLICT"
        | "OPPORTUNITY_NOT_CONFIRMED"
        | "VERTICAL_PAYLOAD_INVALID";
    }>;

export interface ProjectCreationPort {
  createAtomically(command: CreateProjectCommand): Promise<CreateProjectResult>;
}
