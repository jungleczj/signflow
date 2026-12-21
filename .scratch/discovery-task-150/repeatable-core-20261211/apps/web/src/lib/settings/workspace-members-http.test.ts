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

  it("passes through emailDelivery so the owner can be warned", async () => {
    const d = deps({
      inviteMember: vi.fn(async () => ({ email: "a@b.com", emailDelivery: "failed" })),
    });
    const res = await handleInviteMember(
      jsonRequest({ email: "a@b.com", role: "viewer" }),
      d,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ email: "a@b.com", emailDelivery: "failed" });
  });

  it("blocks a full plan at Invite time before any email/account side effect", async () => {
    const d = deps({
      checkSeatCapacity: vi.fn(async () => ({ allowed: false, used: 4, quota: 3 })),
    });
    const res = await handleInviteMember(
      jsonRequest({ email: "a@b.com", role: "viewer" }),
      d,
    );
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      code: "SEAT_LIMIT_REACHED",
      used: 4,
      quota: 3,
    });
    expect(d.inviteMember).not.toHaveBeenCalled();
  });

  it("fails open to the RPC when the seat pre-check throws", async () => {
    const d = deps({
      checkSeatCapacity: vi.fn(async () => {
        throw new Error("BILLING_DOWN");
      }),
    });
    const res = await handleInviteMember(
      jsonRequest({ email: "a@b.com", role: "viewer" }),
      d,
    );
    expect(res.status).toBe(200);
    expect(d.inviteMember).toHaveBeenCalled();
  });

  it("allows the invite when seats are available", async () => {
    const d = deps({
      checkSeatCapacity: vi.fn(async () => ({ allowed: true, used: 2, quota: 3 })),
    });
    const res = await handleInviteMember(
      jsonRequest({ email: "a@b.com", role: "viewer" }),
      d,
    );
    expect(res.status).toBe(200);
    expect(d.inviteMember).toHaveBeenCalled();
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
