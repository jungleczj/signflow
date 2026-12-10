import { describe, expect, it, vi } from "vitest";

import {
  handleChangeRole,
  handleInviteMember,
  handleRemoveMember,
  isEmailAlreadyRegistered,
  type WorkspaceMembersDependencies,
} from "./workspace-members-http";

const actor = async () => "actor-id";

function deps(overrides: Partial<WorkspaceMembersDependencies> = {}): WorkspaceMembersDependencies {
  return {
    verifiedActorUserId: actor,
    hasPaidSubscription: async () => true,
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

  it("requires a paid plan for member management", async () => {
    const d = deps({ hasPaidSubscription: async () => false });
    const invite = await handleInviteMember(
      jsonRequest({ email: "a@b.com", role: "viewer" }),
      d,
    );
    expect(invite.status).toBe(403);
    expect(await invite.json()).toEqual({ code: "PAID_PLAN_REQUIRED" });
    expect(d.inviteMember).not.toHaveBeenCalled();

    const role = await handleChangeRole(
      jsonRequest({ targetUserId: "b".repeat(36), role: "admin" }),
      d,
    );
    expect(role.status).toBe(403);
    expect(d.changeRole).not.toHaveBeenCalled();

    const remove = await handleRemoveMember(
      jsonRequest({ targetUserId: "d".repeat(36) }),
      d,
    );
    expect(remove.status).toBe(403);
    expect(d.removeMember).not.toHaveBeenCalled();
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

describe("isEmailAlreadyRegistered", () => {
  it("matches error_code email_exists", () => {
    expect(isEmailAlreadyRegistered({ error_code: "email_exists", status: 422 })).toBe(true);
  });

  it("matches code email_exists", () => {
    expect(isEmailAlreadyRegistered({ code: "email_exists" })).toBe(true);
  });

  it("matches canonical message", () => {
    expect(
      isEmailAlreadyRegistered({
        message: "A user with this email address has already been registered",
      }),
    ).toBe(true);
  });

  it("matches 422 status fallback", () => {
    expect(isEmailAlreadyRegistered({ status: 422, message: "Unprocessable" })).toBe(true);
  });

  it("does not match unrelated errors", () => {
    expect(isEmailAlreadyRegistered(null)).toBe(false);
    expect(isEmailAlreadyRegistered(new Error("network down"))).toBe(false);
    expect(isEmailAlreadyRegistered({ status: 500, code: "server_error" })).toBe(false);
  });
});
