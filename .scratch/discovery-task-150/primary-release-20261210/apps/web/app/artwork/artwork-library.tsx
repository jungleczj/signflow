"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { ApplicationShell } from "../application-shell";
import type { AccountIdentity } from "../../src/lib/auth/account-presentation";
import type { WorkspaceAccess } from "../../src/lib/auth/workspace-access";
import { dashboardAccessFromProjectResponse } from "../dashboard/dashboard-state";

type Props = Readonly<{
  access: WorkspaceAccess;
  account: AccountIdentity | null;
}>;

export function ArtworkLibrary({ access, account }: Props) {
  const [resolvedAccess, setResolvedAccess] = useState<WorkspaceAccess>(access);
  const [checking, setChecking] = useState(access !== "PUBLIC");

  useEffect(() => {
    if (access === "PUBLIC") {
      setChecking(false);
      return;
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/projects?limit=1", {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (controller.signal.aborted) return;
        const resolved = dashboardAccessFromProjectResponse(response.status, body);
        if (resolved === "MEMBER") setResolvedAccess("MEMBER");
        else if (resolved === "PUBLIC") setResolvedAccess("PUBLIC");
        else if (resolved === "NO_WORKSPACE")
          setResolvedAccess("SIGNED_IN_NO_WORKSPACE");
      } catch {
        // Keep the server-provided access state when the probe fails.
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    })();
    return () => controller.abort();
  }, [access]);

  const member = resolvedAccess === "MEMBER";
  const role = member ? "member" : "read only";

  return (
    <ApplicationShell
      active="artwork"
      organizationName="SignFlow"
      organizationRole={role}
      breadcrumb={["Artwork"]}
      access={resolvedAccess}
      accountIdentity={account}
      signInNext="/artwork"
    >
      <main className="product-page library-page">
        <header className="product-heading">
          <div>
            <span className="product-kicker">Reusable assets</span>
            <h1>Artwork</h1>
            <p>
              Manage original files, vector versions, dimensions, tags, and
              project associations.
            </p>
          </div>
          <Link
            className="button primary"
            href={member ? "/projects" : "/login?next=%2Fartwork"}
          >
            {member ? "Upload artwork" : "Sign in to upload"}
          </Link>
        </header>
        <section className="library-toolbar" aria-label="Artwork controls">
          <label className="library-search">
            <span aria-hidden="true">⌕</span>
            <span className="sr-only">Search artwork</span>
            <input type="search" placeholder="Search artwork, project, or tag…" />
          </label>
          <label>
            <span className="sr-only">Filter artwork type</span>
            <select defaultValue="all">
              <option value="all">All file types</option>
              <option>Vector</option>
              <option>Raster</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Filter project</span>
            <select defaultValue="all">
              <option value="all">All projects</option>
            </select>
          </label>
          <div className="segmented-control" aria-label="Artwork view">
            <button type="button" aria-pressed="true">
              Grid
            </button>
            <button type="button" aria-pressed="false">
              List
            </button>
          </div>
        </section>
        <section className="library-surface" aria-label="Artwork library">
          <div className="library-empty">
            <div className="empty-illustration artwork-illustration">
              <span>◇</span>
              <span>○</span>
              <span>／</span>
            </div>
            <h2>
              {checking
                ? "Checking your artwork library…"
                : member
                  ? "Your artwork library is empty"
                  : "Sign in to view your artwork library"}
            </h2>
            <p>
              {member
                ? "Upload a PNG, JPEG, PDF, SVG, or EPS. Original and generated vector versions stay separate and traceable."
                : "Tenant artwork is private. SignFlow never substitutes customer files with samples."}
            </p>
            <Link
              className="button secondary"
              href={member ? "/projects" : "/login?next=%2Fartwork"}
            >
              {member ? "Choose a Project" : "Sign in"}
            </Link>
          </div>
        </section>
      </main>
    </ApplicationShell>
  );
}
