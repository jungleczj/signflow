/* eslint-disable @next/next/no-img-element -- dynamic library/SVG assets are not optimizable by next/image */
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  parseArtworkResponse,
  type ArtworkItem,
} from "../../../../artwork/artwork-library-model";
import {
  artworkPickerThumbnailUrl,
  filterPickableArtworks,
  libraryItemFileName,
} from "./artwork-library-picker-model";
import styles from "./artwork-library-picker-dialog.module.css";

export function ArtworkLibraryPickerDialog({
  onClose,
  onPick,
}: Readonly<{
  onClose: () => void;
  onPick: (file: File, item: ArtworkItem) => void;
}>) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [items, setItems] = useState<readonly ArtworkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickingId, setPickingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/artwork-library", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("LOAD_FAILED");
        if (controller.signal.aborted) return;
        setItems(parseArtworkResponse(await response.json()));
      } catch {
        if (!controller.signal.aborted) setError("Could not load the artwork library.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    closeRef.current?.focus();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  const visible = useMemo(
    () => filterPickableArtworks(items, query),
    [items, query],
  );

  async function pick(item: ArtworkItem) {
    if (pickingId) return;
    setPickingId(item.id);
    setError(null);
    try {
      const response = await fetch(artworkPickerThumbnailUrl(item), {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("ASSET_FETCH_FAILED");
      const blob = await response.blob();
      const file = new File([blob], libraryItemFileName(item), {
        type: item.mimeType,
      });
      onPick(file, item);
    } catch {
      setError(`Could not load "${item.name}". Try another item.`);
      setPickingId(null);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-label="Choose from artwork library"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className={styles.header}>
        <div>
          <h2>From Library</h2>
          <p>Choose an image from your artwork library.</p>
        </div>
        <button
          ref={closeRef}
          className={styles.closeButton}
          type="button"
          aria-label="Close artwork library"
          onClick={onClose}
        >
          ×
        </button>
      </div>
      <div className={styles.body}>
        <input
          className={styles.search}
          type="search"
          placeholder="Search by name or tag"
          aria-label="Search artwork library"
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
        />
        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}
        {loading ? (
          <p className={styles.status} role="status">
            Loading artwork library…
          </p>
        ) : null}
        {!loading && visible.length === 0 ? (
          <p className={styles.status}>
            {query
              ? "No matching images in your library."
              : "No images in your library yet. Upload artwork first."}
          </p>
        ) : null}
        <div className={styles.grid}>
          {visible.map((item) => (
            <button
              key={item.id}
              className={styles.card}
              type="button"
              disabled={pickingId !== null}
              aria-label={`Use ${item.name} from library`}
              onClick={() => void pick(item)}
            >
              <span className={styles.thumb}>
                <img src={artworkPickerThumbnailUrl(item)} alt="" />
              </span>
              <span className={styles.cardName}>
                {pickingId === item.id ? "Adding…" : item.name}
              </span>
            </button>
          ))}
        </div>
      </div>
    </dialog>
  );
}
