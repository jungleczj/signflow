import { beforeEach, describe, expect, it, vi } from "vitest";

const { redirect, readServerWorkspaceSession } = vi.hoisted(() => ({
  redirect: vi.fn(),
  readServerWorkspaceSession: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("../../../src/lib/auth/server-workspace-access", () => ({
  readServerWorkspaceSession,
}));

import ProjectWorkspacePage from "./page";

describe("Project workspace legacy Mockups URL", () => {
  beforeEach(() => {
    redirect.mockReset();
    readServerWorkspaceSession.mockReset();
    redirect.mockImplementation((href: string) => {
      throw new Error(`redirect:${href}`);
    });
  });

  it("redirects the retired stage URL to the Project Details Mockups section before auth or data loading", async () => {
    await expect(
      ProjectWorkspacePage({
        params: Promise.resolve({ projectId: "p 11" }),
        searchParams: Promise.resolve({ stage: "mockups" }),
      }),
    ).rejects.toThrow("redirect:/projects/p%2011?stage=details#mockups");

    expect(readServerWorkspaceSession).not.toHaveBeenCalled();
  });
});
