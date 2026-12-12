/* eslint-disable @next/next/no-img-element -- dynamic API/SVG assets are not optimizable by next/image */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { ApplicationShell } from "../application-shell";
import type { AccountIdentity } from "../../src/lib/auth/account-presentation";
import type { WorkspaceAccess } from "../../src/lib/auth/workspace-access";
import { dashboardAccessFromProjectResponse } from "../dashboard/dashboard-state";
import {
  assetUrl,
  fileExtension,
  parseArtworkResponse,
  type ArtworkItem,
} from "./artwork-library-model";
import { ArtworkDetailsDialog, UploadArtworkDialog } from "./artwork-dialogs";
import styles from "./artwork-library.module.css";

type Props = Readonly<{
  access: WorkspaceAccess;
  account: AccountIdentity | null;
  roleLabel?: string;
}>;

export function ArtworkLibraryClient({ access, account, roleLabel }: Props) {
  const [resolvedAccess, setResolvedAccess] = useState<WorkspaceAccess>(access);
  const [checking, setChecking] = useState(access !== "PUBLIC");
  const [items, setItems] = useState<ArtworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [selected, setSelected] = useState<ArtworkItem | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);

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
        // keep server-provided access
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    })();
    return () => controller.abort();
  }, [access]);

  const member = resolvedAccess === "MEMBER";
  const role = member ? "member" : "read only";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/artwork-library", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("LOAD_FAILED");
      setItems(parseArtworkResponse(await response.json()));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!member) {
      setLoading(false);
      return;
    }
    void load();
  }, [member, load]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter === "vector" && !isVector(item)) return false;
      if (typeFilter === "raster" && isVector(item)) return false;
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.tags.some((tag) => tag.toLowerCase().includes(query))
      );
    });
  }, [items, search, typeFilter]);

  return (
    <ApplicationShell
      active="artwork"
      organizationName="SignFlow"
      organizationRole={resolvedAccess === "MEMBER" ? (roleLabel ?? role) : "read only"}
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
            <p>Manage original files, vector versions, dimensions, tags, and project associations.</p>
          </div>
          {member ? (
            <button type="button" className="button primary" onClick={() => setUploadOpen(true)}>
              Upload artwork
            </button>
          ) : (
            <a className="button primary" href="/login?next=%2Fartwork">Sign in to upload</a>
          )}
        </header>

        <section className="library-toolbar" aria-label="Artwork controls">
          <label className="library-search">
            <span aria-hidden="true">⌕</span>
            <span className="sr-only">Search artwork</span>
            <input type="search" placeholder="Search artwork, project, or tag…"
              value={search} onChange={(e) => setSearch(e.target.value)} />
          </label>
          <label>
            <span className="sr-only">Filter artwork type</span>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All file types</option>
              <option value="vector">Vector</option>
              <option value="raster">Raster</option>
            </select>
          </label>
        </section>

        <section className={styles.grid} aria-label="Artwork library">
          {loading ? (
            <div className="library-empty"><h2>Loading artwork library…</h2></div>
          ) : visible.length === 0 ? (
            <div className="library-empty">
              <div className="empty-illustration artwork-illustration">
                <span>◇</span><span>○</span><span>／</span>
              </div>
              <h2>
                {member
                  ? search || typeFilter !== "all"
                    ? "No artwork matches your filters"
                    : "Your artwork library is empty"
                  : "Sign in to view your artwork library"}
              </h2>
              <p>
                {member
                  ? "Upload a PNG, JPEG, PDF, SVG, or EPS. Original and generated vector versions stay separate and traceable."
                  : "Tenant artwork is private. SignFlow never substitutes customer files with samples."}
              </p>
            </div>
          ) : (
            visible.map((item) => (
              <button key={item.id} type="button" className={styles.card}
                onClick={() => setSelected(item)}>
                <div className={`${styles.thumb} ${isVector(item) ? styles.vectorThumb : ""}`}>
                  <img src={assetUrl(item.contentHash, { version: item.id })} alt={item.name} loading="lazy" />
                  <span className={styles.typeBadge}>{fileExtension(item)}</span>
                </div>
                <div className={styles.cardBody}>
                  <div className={styles.cardName}>{item.name}</div>
                  <div className={styles.cardMeta}>
                    {item.width && item.height ? `${item.width}×${item.height}` : fileExtension(item)}
                    {item.backgroundRemoved ? " · Background removed" : ""}
                  </div>
                  {item.tags.length > 0 ? (
                    <div className={styles.tagRow}>
                      {item.tags.slice(0, 3).map((tag) => <span key={tag} className={styles.tag}>{tag}</span>)}
                    </div>
                  ) : null}
                </div>
              </button>
            ))
          )}
        </section>
      </main>

      {selected ? (
        <ArtworkDetailsDialog item={selected} member={member}
          onClose={() => setSelected(null)}
          onSaved={() => { void load(); }} />
      ) : null}
      {uploadOpen ? (
        <UploadArtworkDialog member={member}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => { void load(); }} />
      ) : null}
    </ApplicationShell>
  );
}

function isVector(item: ArtworkItem): boolean {
  return (
    item.mimeType === "image/svg+xml" ||
    item.mimeType === "application/pdf" ||
    item.mimeType === "application/postscript" ||
    item.mimeType === "application/illustrator"
  );
}
