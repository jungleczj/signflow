import { describe, expect, it } from "vitest";

import {
  ActiveMembershipRequiredError,
  requireActiveMembership,
  type ActiveMembershipGateway,
} from "./require-active-membership";

describe("requireActiveMembership", () => {
  it("returns the verified actor's active membership for the requested organization", async () => {
    const gateway: ActiveMembershipGateway = {
      getVerifiedActorUserId: async () => "user-a",
      findActiveMembership: async () => ({
        organizationId: "organization-a",
        actorUserId: "user-a",
        role: "sales",
        status: "active",
      }),
    };

    await expect(
      requireActiveMembership(
        {
          organizationId: "organization-a",
          actorUserId: "user-a",
          traceId: "trace-a",
        },
        gateway,
      ),
    ).resolves.toEqual({
      organizationId: "organization-a",
      actorUserId: "user-a",
      role: "sales",
    });
  });

  it("rejects a disabled membership even when the requested actor matches", async () => {
    const gateway: ActiveMembershipGateway = {
      getVerifiedActorUserId: async () => "user-a",
      findActiveMembership: async () => ({
        organizationId: "organization-a",
        actorUserId: "user-a",
        role: "sales",
        status: "disabled",
      }),
    };

    await expect(
      requireActiveMembership(
        {
          organizationId: "organization-a",
          actorUserId: "user-a",
          traceId: "trace-a",
        },
        gateway,
      ),
    ).rejects.toMatchObject({
      code: "ACTIVE_MEMBERSHIP_REQUIRED",
      traceId: "trace-a",
    });
  });

  it("rejects a caller-supplied actor that does not match verified claims", async () => {
    const gateway: ActiveMembershipGateway = {
      getVerifiedActorUserId: async () => "user-b",
      findActiveMembership: async () => null,
    };

    await expect(
      requireActiveMembership(
        {
          organizationId: "organization-a",
          actorUserId: "user-a",
          traceId: "trace-a",
        },
        gateway,
      ),
    ).rejects.toBeInstanceOf(ActiveMembershipRequiredError);
  });
});
