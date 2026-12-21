import * as React from "react";
import { beforeEach, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({ push: vi.fn() }));
const hooks = vi.hoisted(() => ({
  states: [] as unknown[],
  index: 0,
  effects: [] as Array<() => void | (() => void)>,
}));
const reads = vi.hoisted(() => ({
  workspace: vi.fn(),
  checklist: vi.fn(),
  subscribe: vi.fn(),
}));
vi.mock("../../../src/lib/projects/project-artifacts-events", () => ({
  subscribeProjectArtifactChanges: reads.subscribe,
}));
vi.mock("../../../src/lib/projects/mockup-client", () => ({
  loadMockupWorkspace: reads.workspace,
}));
vi.mock("./survey-checklist-state", () => ({
  createSurveyChecklistController: () => ({
    subscribe: () => () => {},
    dispose: () => {},
    load: reads.checklist,
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  return {
    ...actual,
    useState: (initial: unknown) => {
      const index = hooks.index++;
      const value =
        index < hooks.states.length
          ? hooks.states[index]
          : typeof initial === "function"
            ? (initial as () => unknown)()
            : initial;
      return [value, vi.fn()];
    },
    useCallback: <T,>(callback: T) => callback,
    useEffect: (effect: () => void | (() => void)) => hooks.effects.push(effect),
    useRef: (initial: unknown) => ({ current: initial }),
  };
});

import { ProjectMockupWorkspace } from "./project-mockup-workspace";
import { ProjectMockupComposition } from "./project-mockup-composition";
import { emptyProjectStageDraft } from "./project-stage-drafts";
import type { MockupSign } from "../../../src/lib/projects/mockup-read-model";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const sign: MockupSign = {
  id: "8",
  name: "Storefront",
  photos: [
    {
      id: "19",
      hash: "a".repeat(64),
      contentType: "image/png",
      widthPixels: 1000,
      heightPixels: 600,
      createdAt: "2026-11-13T00:00:00Z",
      assetUrl: "/fixture-photo.png",
    },
  ],
  measurements: [],
  artworks: [],
  cleanups: [],
  concepts: [],
};

type Element = React.ReactElement<Record<string, unknown>>;
function find(
  node: unknown,
  predicate: (element: Element) => boolean,
): Element {
  if (Array.isArray(node)) {
    for (const child of node) {
      try {
        return find(child, predicate);
      } catch {}
    }
  } else if (React.isValidElement<Record<string, unknown>>(node)) {
    if (predicate(node)) return node;
    return find(node.props.children, predicate);
  }
  throw new Error("TEST_ELEMENT_NOT_FOUND");
}

function renderAssets(mode: "survey" | "mockups") {
  hooks.states = [
    { projectId: "42", organizationId: "7", signs: [sign] },
    sign.id,
    null,
    true,
    "READY",
    null,
  ];
  hooks.index = 0;
  const onStageChange = vi.fn();
  const workspace = ProjectMockupWorkspace({
    projectId: "42",
    expectedProjectVersion: 1,
    mode,
    draft: emptyProjectStageDraft,
    workflowState: "IDLE",
    workflowError: null,
    onDraftAction: vi.fn(),
    onStageChange,
    onProjectRefresh: vi.fn(),
    onWorkspaceChange: vi.fn(),
  });
  const assets = find(
    workspace,
    (element) =>
      typeof element.type === "function" &&
      element.type.name ===
        (mode === "survey" ? "SurveyAssets" : "MockupAssets"),
  );
  hooks.states = [];
  hooks.index = 0;
  return {
    tree: (assets.type as (props: Record<string, unknown>) => React.ReactNode)(
      assets.props,
    ),
    onStageChange,
  };
}

beforeEach(() => {
  navigation.push.mockClear();
  hooks.effects = [];
  hooks.states = [];
  hooks.index = 0;
});

it("refreshes the Survey checklist and ignores stale Mockup reads after a project change", async () => {
  const onWorkspaceChange = vi.fn();
  const current = { projectId: "42", organizationId: "7", signs: [sign] };
  let completeOld!: (value: unknown) => void;
  reads.workspace
    .mockReturnValueOnce(new Promise((resolve) => { completeOld = resolve; }))
    .mockResolvedValueOnce(current);
  ProjectMockupWorkspace({
    projectId: "42",
    expectedProjectVersion: 1,
    mode: "survey",
    draft: emptyProjectStageDraft,
    workflowState: "IDLE",
    workflowError: null,
    onDraftAction: vi.fn(),
    onStageChange: vi.fn(),
    onProjectRefresh: vi.fn(),
    onWorkspaceChange,
  });
  const dispose = hooks.effects.map((effect) => effect());
  try {
    expect(reads.subscribe).toHaveBeenCalledWith("42", expect.any(Function));
    reads.subscribe.mock.calls[0][1]();
    await Promise.resolve();
    completeOld({ ...current, signs: [] });
    await Promise.resolve();
    expect(reads.checklist.mock.calls).toEqual([["42"], ["42"]]);
    expect(onWorkspaceChange.mock.calls).toEqual([[current]]);
  } finally {
    for (const cleanup of dispose) cleanup?.();
  }
});

it("opens the canonical sign editor from Survey instead of mounting the inactive mockup stage", () => {
  const { tree, onStageChange } = renderAssets("survey");
  const action = find(
    tree,
    (element) =>
      element.type === "button" && element.props.children === "Use in Mockups",
  );
  expect(action.props.disabled).toBe(false);
  (action.props.onClick as () => void)();
  expect(navigation.push).toHaveBeenCalledWith(
    "/projects/42/mockups/new?signId=8",
  );
  expect(onStageChange).not.toHaveBeenCalled();
});

it("gives the remaining reference composition a real editor navigation callback", () => {
  const { tree, onStageChange } = renderAssets("mockups");
  const composition = find(
    tree,
    (element) => element.type === ProjectMockupComposition,
  );
  (composition.props.onGenerate as () => void)();
  expect(navigation.push).toHaveBeenCalledWith(
    "/projects/42/mockups/new?signId=8",
  );
  expect(onStageChange).not.toHaveBeenCalled();
});
