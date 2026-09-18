import type {
  CreateProjectCommand,
  CreateProjectResult,
  ProjectCreationPort,
} from "./project-types";

export async function createProject(
  command: CreateProjectCommand,
  port: ProjectCreationPort,
): Promise<CreateProjectResult> {
  const rejection = validateCreateProjectCommand(command);
  if (rejection) {
    return rejection;
  }

  return port.createAtomically(command);
}

function validateCreateProjectCommand(
  command: CreateProjectCommand,
): Extract<CreateProjectResult, { status: "REJECTED" }> | null {
  if (
    command.origin === "OPPORTUNITY_CONVERSION" &&
    !hasText(command.originOpportunityId)
  ) {
    return { status: "REJECTED", reason: "ORIGIN_OPPORTUNITY_REQUIRED" };
  }

  if (command.origin === "CRM_IMPORT" && !hasText(command.externalImportRef)) {
    return { status: "REJECTED", reason: "EXTERNAL_IMPORT_REF_REQUIRED" };
  }

  if (command.verticalKey !== "SIGNAGE" || !hasRequiredText(command)) {
    return { status: "REJECTED", reason: "VERTICAL_PAYLOAD_INVALID" };
  }

  const primaryContactCount = command.contacts.filter(
    (contact) => contact.role === "PRIMARY",
  ).length;
  if (primaryContactCount > 1) {
    return { status: "REJECTED", reason: "VERTICAL_PAYLOAD_INVALID" };
  }

  return null;
}

function hasRequiredText(command: CreateProjectCommand): boolean {
  return [
    command.client.name,
    command.project.name,
    command.project.notes,
    command.site.addressLine1,
    command.site.city,
    command.site.region,
    command.site.postalCode,
  ].every(hasText);
}

function hasText(value: string | null): boolean {
  return typeof value === "string" && value.trim().length > 0;
}
