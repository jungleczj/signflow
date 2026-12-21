import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const linkState = vi.hoisted(() => ({ pending: false }));
vi.mock("next/link", () => ({ useLinkStatus: () => linkState }));

import { NavigationPending } from "./navigation-pending";

describe("NavigationPending", () => {
  it("shows an immediate status while a menu route waits for the server", () => {
    linkState.pending = true;
    expect(renderToStaticMarkup(<NavigationPending />)).toContain(
      "Opening page",
    );
    linkState.pending = false;
    expect(renderToStaticMarkup(<NavigationPending />)).toBe("");
  });
});
