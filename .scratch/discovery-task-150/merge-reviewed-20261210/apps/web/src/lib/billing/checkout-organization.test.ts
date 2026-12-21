import { describe, expect, it, vi } from "vitest";

import type { OrganizationBootstrapCommand } from "../onboarding/onboarding-http";
import {
  resolveCheckoutOrganization,
  type CheckoutOrganizationDependencies,
} from "./checkout-organization";

const ACTOR = "f8d2a89d-ab46-4b7f-89c7-b9d2a4b6d6f1";

function deps(
  overrides: Partial<CheckoutOrganizationDependencies> = {},
): CheckoutOrganizationDependencies {
  return {
    findActiveOrganizationId: vi.fn(async () => 25),
    bootstrapOrganization: vi.fn(async () => undefined),
    traceId: () => "trace-1",
    ...overrides,
  };
}

describe("resolveCheckoutOrganization", () => {
  it("reuses an existing active workspace without bootstrapping", async () => {
    const dependencies = deps();
    const result = await resolveCheckoutOrganization(ACTOR, dependencies);

    expect(result).toEqual({
      ok: true,
      organizationId: 25,
      created: false,
    });
    expect(dependencies.bootstrapOrganization).not.toHaveBeenCalled();
  });

  it("bootstraps a default workspace for a brand-new user and re-reads membership", async () => {
    const findActiveOrganizationId = vi
      .fn(async (_actorUserId: string): Promise<number | null> => null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(42);
    const bootstrapOrganization = vi.fn(
      async (_command: OrganizationBootstrapCommand): Promise<void> => undefined,
    );
    const dependencies = deps({ findActiveOrganizationId, bootstrapOrganization });

    const result = await resolveCheckoutOrganization(ACTOR, dependencies);

    expect(result).toEqual({ ok: true, organizationId: 42, created: true });
    expect(bootstrapOrganization).toHaveBeenCalledTimes(1);
    const command = vi.mocked(bootstrapOrganization).mock.calls[0]![0];
    expect(command.actorUserId).toBe(ACTOR);
    expect(command.name).toBe("My Sign Shop");
    expect(command.timezone).toBe("UTC");
    expect(command.idempotencyKey).toBe(`organization-bootstrap:${ACTOR}`);
    expect(command.slug).toMatch(/^my-sign-shop-[0-9a-f]{8}$/);
    expect(command.commandHash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(command.traceId).toBe("trace-1");
    expect(findActiveOrganizationId).toHaveBeenCalledTimes(2);
  });

  it("fails closed when bootstrap throws", async () => {
    const dependencies = deps({
      findActiveOrganizationId: vi.fn(async () => null),
      bootstrapOrganization: vi.fn(async () => {
        throw new Error("ACTIVE_ORGANIZATION_ALREADY_EXISTS");
      }),
    });

    const result = await resolveCheckoutOrganization(ACTOR, dependencies);

    expect(result).toEqual({ ok: false, code: "WORKSPACE_BOOTSTRAP_FAILED" });
  });

  it("fails closed when bootstrap succeeds but no active membership is visible", async () => {
    const dependencies = deps({
      findActiveOrganizationId: vi.fn(async () => null),
    });

    const result = await resolveCheckoutOrganization(ACTOR, dependencies);

    expect(result).toEqual({ ok: false, code: "WORKSPACE_BOOTSTRAP_FAILED" });
    expect(dependencies.bootstrapOrganization).toHaveBeenCalledTimes(1);
  });
});
