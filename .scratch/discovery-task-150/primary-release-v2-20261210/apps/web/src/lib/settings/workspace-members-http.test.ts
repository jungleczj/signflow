import { describe, expect, it, vi } from "vitest";

import {
  handleChangeRole,
  handleInviteMember,
  handleRemoveMember,
  type WorkspaceMembersDependencies,
} from "./workspace-members-http";

const actor = async () => "actor-id";

function deps(overrides: Partial<WorkspaceMembersDependencies> = {}): WorkspaceMembersDependencies {
  return {
    verifiedActorUserId: actor,
    changeRole: vi.fn(async () => ({ ok: true })),
    removeMember: vi.fn(async () => ({ ok: true })),
    inviteMember: vi.fn(async () => ({ ok: true })),
    ...overrides,
  };
}

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/api/workspace-members", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("workspace member handlers", () => {
  it("rejects unauthenticated callers", async () => {
    const d = deps({ verifiedActorUserId: async () => null });
    const res = await handleChangeRole(jsonRequest({ targetUserId: "x", role: "admin" }), d);
    expect(res.status).toBe(401);
  });

  it("validates role changes", async () => {
    const d = deps();
    const res = await handleChangeRole(
      jsonRequest({ targetUserId: "b".repeat(36), role: "superuser" }),
      d,
    );
    expect(res.status).toBe(400);
    expect(d.changeRole).not.toHaveBeenCalled();
  });

  it("changes a valid role", async () => {
    const d = deps();
    const res = await handleChangeRole(
      jsonRequest({ targetUserId: "c".repeat(36), role: "surveyor" }),
      d,
    );
    expect(res.status).toBe(200);
    expect(d.changeRole).toHaveBeenCalledWith("c".repeat(36), "surveyor");
  });

  it("rejects inviting an owner role", async () => {
    const d = deps();
    const res = await handleInviteMember(
      jsonRequest({ email: "a@b.com", role: "owner" }),
      d,
    );
    expect(res.status).toBe(400);
    expect(d.inviteMember).not.toHaveBeenCalled();
  });

  it("invites with a valid email and role", async () => {
    const d = deps();
    const res = await handleInviteMember(
      jsonRequest({ email: "Teammate@Example.com", role: "viewer" }),
      d,
    );
    expect(res.status).toBe(200);
    expect(d.inviteMember).toHaveBeenCalledWith({
      email: "teammate@example.com",
      role: "viewer",
    });
  });

  it("removes a member", async () => {
    const d = deps();
    const res = await handleRemoveMember(
      jsonRequest({ targetUserId: "d".repeat(36) }),
      d,
    );
    expect(res.status).toBe(200);
    expect(d.removeMember).toHaveBeenCalledWith("d".repeat(36));
  });
});
