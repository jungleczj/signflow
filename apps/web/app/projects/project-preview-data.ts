import type { ProjectWorkspaceView } from "./project-ui-model";

export const previewProjects = [
  {
    id: "preview-riverside",
    organizationId: "preview",
    clientName: "Northstar Dental Group",
    name: "Riverside monument & channel letters",
    origin: "MANUAL",
    currentMilestone: "details_complete",
    address: "1840 Riverside Drive, Austin, TX 78741",
    signCount: 3,
    mapCount: 2,
    updatedAt: "2026-09-18T08:00:00.000Z",
  },
] as const;

export const previewWorkspace: ProjectWorkspaceView &
  Readonly<{
    clientName: string;
    address: string;
    notes: string;
    contacts: readonly Readonly<{ name: string; role: string; email: string }>[];
    maps: readonly Readonly<{ id: string; label: string; type: string }>[];
    opportunityLinks: readonly Readonly<{
      id: string;
      opportunityId: string;
      businessName: string;
      role: "ORIGIN" | "RELATED";
    }>[];
  }> = {
  project: {
    id: "preview-riverside",
    name: "Riverside monument & channel letters",
    currentMilestone: "details_complete",
    version: 1,
    origin: "MANUAL",
  },
  clientName: "Northstar Dental Group",
  address: "1840 Riverside Drive, Austin, TX 78741",
  notes: "Replace the monument face and coordinate channel letters with the tenant opening.",
  contacts: [
    { name: "Avery Morgan", role: "Primary", email: "avery@example.com" },
  ],
  opportunityLinks: [],
  maps: [
    { id: "satellite", label: "Satellite map", type: "SATELLITE" },
    { id: "floor-plan", label: "Lobby floor plan", type: "FLOOR_PLAN" },
  ],
  signs: [
    {
      id: "sign-a",
      name: "Monument sign",
      placements: [
        { mapId: "satellite", x: 0.35, y: 0.58 },
        { mapId: "floor-plan", x: 0.72, y: 0.31 },
      ],
    },
    {
      id: "sign-b",
      name: "Channel letters",
      placements: [{ mapId: "satellite", x: 0.68, y: 0.4 }],
    },
  ],
};
