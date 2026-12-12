import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

Object.assign(globalThis, { React });

const { redirect, readServerWorkspaceSession, ProjectWorkspaceScreen } =
  vi.hoisted(() => ({
    redirect: vi.fn(),
    readServerWorkspaceSession: vi.fn(),
    ProjectWorkspaceScreen: vi.fn(() => null),
  }));

vi.mock("next/navigation", () => ({ redirect }));
vi.mock("../../../src/lib/auth/server-workspace-access", () => ({
  readServerWorkspaceSession,
}));
vi.mock("./project-workspace", () => ({ ProjectWorkspaceScreen }));

describe("Project workspace legacy Mockups URL", () => {
  beforeEach(() => {
    redirect.mockReset();
    readServerWorkspaceSession.mockReset();
    redirect.mockImplementation((href: string) => {
      throw new Error(`redirect:${href}`);
    });
  });

  it("redirects the retired stage URL to the Project Details Mockups section before auth or data loading", async () => {
    const { default: ProjectWorkspacePage } = await import("./page");
    await expect(
      ProjectWorkspacePage({
        params: Promise.resolve({ projectId: "p 11" }),
        searchParams: Promise.resolve({ stage: "mockups" }),
      }),
    ).rejects.toThrow("redirect:/projects/p%2011?stage=details#mockups");

    expect(readServerWorkspaceSession).not.toHaveBeenCalled();
  });
});

describe("Project workspace account role", () => {
  beforeEach(() => {
    redirect.mockReset();
    readServerWorkspaceSession.mockReset();
    ProjectWorkspaceScreen.mockReset();
  });

  it("passes the server-authoritative role to the workspace shell", async () => {
    readServerWorkspaceSession.mockResolvedValue({
      access: "MEMBER",
      account: null,
      role: "owner",
      capabilities: {},
    });
    const { default: ProjectWorkspacePage } = await import("./page");

    const element = (await ProjectWorkspacePage({
      params: Promise.resolve({ projectId: "42" }),
      searchParams: Promise.resolve({}),
    })) as React.ReactElement<Record<string, unknown>>;

    expect(element.props).toEqual(
      expect.objectContaining({
        projectId: "42",
        access: "MEMBER",
        roleLabel: "Owner",
      }),
    );
  });
});
