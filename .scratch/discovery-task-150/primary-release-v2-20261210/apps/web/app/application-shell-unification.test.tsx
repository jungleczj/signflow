import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ApplicationShell } from "./application-shell";

const account = { name: "Alex Owner", email: "owner@example.com" };

function sidebarFor(variant: "default" | "project-reference") {
  // Vitest compiles this Next component with classic JSX; Next injects React in production.
  Object.assign(globalThis, { React });
  const html = renderToStaticMarkup(
    <ApplicationShell
      active="projects"
      organizationName="SignFlow"
      organizationRole="owner"
      breadcrumb={["Projects"]}
      access="MEMBER"
      accountIdentity={account}
      signInNext="/projects"
      variant={variant}
    >
      <main>Project</main>
    </ApplicationShell>,
  );
  return html.match(/<aside[\s\S]*?<\/aside>/)?.[0] ?? "";
}

describe("shared application sidebar", () => {
  it("shows the same primary and utility menu on standard and project pages", () => {
    for (const variant of ["default", "project-reference"] as const) {
      const sidebar = sidebarFor(variant);
      for (const label of [
        "Home",
        "Opportunities",
        "Projects",
        "Artwork",
        "Templates",
        "Settings",
        "Help &amp; support",
        "Alex Owner",
      ]) {
        expect(sidebar).toContain(label);
      }
      expect(sidebar).not.toContain("Recent Projects");
      expect(sidebar).not.toContain("Work Library");
      expect(sidebar).not.toContain("Proposal Templates");
    }
  });
});
