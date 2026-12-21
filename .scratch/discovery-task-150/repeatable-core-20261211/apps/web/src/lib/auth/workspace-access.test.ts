import { describe, expect, it } from "vitest";

import { resolveWorkspaceAccess } from "./workspace-access";

describe("resolveWorkspaceAccess", () => {
  it("keeps a visitor in public mode", async () => {
    await expect(
      resolveWorkspaceAccess({
        hasSessionCredential: async () => false,
      }),
    ).resolves.toBe("PUBLIC");
  });

  it("defers workspace authorization to the tenant API when a session credential exists", async () => {
    await expect(
      resolveWorkspaceAccess({
        hasSessionCredential: async () => true,
      }),
    ).resolves.toBe("SESSION_PENDING");
  });
});
