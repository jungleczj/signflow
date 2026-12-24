"use client";

import React, {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import {
  buildDiscoveryMapModel,
  clusterDiscoveryPoints,
  fitDiscoveryMap,
  panDiscoveryMap,
  projectDiscoveryPoint,
  visibleDiscoveryTiles,
  type DiscoveryViewport,
} from "./discovery-map-model";
import styles from "./discovery-map.module.css";

export function OpportunityDiscoveryMap({
  records,
  selectedId,
  onSelect,
  illustrateAustin = false,
}: Readonly<{
  records: readonly OpportunityRecord[];
  selectedId?: string;
  onSelect: (id: string) => void;
  illustrateAustin?: boolean;
}>) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    viewport: DiscoveryViewport;
  } | null>(null);
  const previousSelection = useRef<string | undefined>(undefined);
  const instructionsId = useId();
  const model = useMemo(() => buildDiscoveryMapModel(records), [records]);
  const selected = model.points.some((point) => point.id === selectedId)
    ? records.find((record) => record.id === selectedId)
    : undefined;
  const dataKey = model.points
    .map((point) => `${point.id}:${point.latitude}:${point.longitude}`)
    .sort()
    .join("|");
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [movedView, setMovedView] = useState<{
    key: string;
    viewport: DiscoveryViewport;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [tileStatus, setTileStatus] = useState<
    Record<string, "ready" | "error">
  >({});
  const fitted = useMemo(
    () => fitDiscoveryMap(model.points, size),
    [model.points, size],
  );
  const viewport = movedView?.key === dataKey ? movedView.viewport : fitted;
  const tiles = visibleDiscoveryTiles(
    model.points.length ? viewport : null,
    size,
  );
  const groups = viewport
    ? clusterDiscoveryPoints(model.points, viewport, size, selectedId)
    : [];
  const illustration =
    illustrateAustin && viewport ? austinArtwork(viewport, size) : null;
  const basemapError = tiles.some((tile) => tileStatus[tile.key] === "error");
  const loading = !viewport || tiles.some((tile) => !tileStatus[tile.key]);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () =>
      setSize((previous) =>
        previous.width === element.clientWidth &&
        previous.height === element.clientHeight
          ? previous
          : { width: element.clientWidth, height: element.clientHeight },
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!selectedId) {
      previousSelection.current = undefined;
      return;
    }
    if (!viewport || previousSelection.current === selectedId) return;
    const point = model.points.find((item) => item.id === selectedId);
    if (!point) return;
    previousSelection.current = selectedId;
    setMovedView({
      key: dataKey,
      viewport: {
        latitude: point.latitude,
        longitude: point.longitude,
        zoom: Math.max(viewport.zoom, 15),
      },
    });
  }, [selectedId, model.points, viewport, dataKey]);

  function move(next: DiscoveryViewport) {
    setMovedView({ key: dataKey, viewport: next });
  }
  function zoom(delta: number) {
    if (viewport)
      move({
        ...viewport,
        zoom: Math.max(2, Math.min(19, viewport.zoom + delta)),
      });
  }
  function stopDrag(event: PointerEvent<HTMLElement>, commit: boolean) {
    const active = drag.current;
    if (!active || active.id !== event.pointerId) return;
    drag.current = null;
    if (stage.current) stage.current.style.transform = "";
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (commit)
      move(
        panDiscoveryMap(
          active.viewport,
          event.clientX - active.x,
          event.clientY - active.y,
        ),
      );
  }
  function pointerDown(event: PointerEvent<HTMLElement>) {
    if (
      !viewport ||
      event.button !== 0 ||
      (event.target instanceof Element &&
        event.target.closest("button,a,[data-map-summary]"))
    )
      return;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      viewport,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  function pointerMove(event: PointerEvent<HTMLElement>) {
    const active = drag.current;
    if (active?.id === event.pointerId && stage.current)
      stage.current.style.transform = `translate(${event.clientX - active.x}px, ${event.clientY - active.y}px)`;
  }
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    if (!viewport || event.target !== event.currentTarget) return;
    const pan: Record<string, [number, number]> = {
      ArrowLeft: [80, 0],
      ArrowRight: [-80, 0],
      ArrowUp: [0, 80],
      ArrowDown: [0, -80],
    };
    if (pan[event.key]) {
      event.preventDefault();
      move(panDiscoveryMap(viewport, ...pan[event.key]));
    } else if (["+", "=", "-", "Home"].includes(event.key)) {
      event.preventDefault();
      if (event.key === "Home") setMovedView(null);
      else zoom(event.key === "-" ? -1 : 1);
    }
  }
  function markTile(key: string, status: "ready" | "error") {
    setTileStatus((previous) =>
      previous[key] === status ? previous : { ...previous, [key]: status },
    );
  }

  if (!model.points.length)
    return (
      <section
        ref={root}
        className={`map-panel ${styles.root} ${styles.empty}`}
        role="region"
        aria-label="Opportunity map"
      >
        <div role="status">
          <strong>No mapped opportunities</strong>
          <p>
            {records.length
              ? "Results without source evidence or valid coordinates are omitted from the map. They remain available in the list."
              : "Source-backed opportunities with coordinates will appear here."}
          </p>
        </div>
      </section>
    );

  return (
    <section
      ref={root}
      className={`map-panel ${styles.root}`}
      role="region"
      aria-label="Opportunity map"
      aria-describedby={instructionsId}
      tabIndex={0}
      data-dragging={dragging || undefined}
      onKeyDown={keyDown}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={(event) => stopDrag(event, true)}
      onPointerCancel={(event) => stopDrag(event, false)}
      onLostPointerCapture={(event) => stopDrag(event, false)}
    >
      <p id={instructionsId} className={styles.srOnly}>
        Drag to pan. Use arrow keys to pan, plus or minus to zoom, and Home to
        reset. Select a point to open its opportunity in the list.
      </p>
      <div ref={stage} className={styles.stage}>
        <div
          className={styles.tiles}
          data-atlas={illustration ? "" : undefined}
          aria-hidden="true"
        >
          {tiles.map((tile) => (
            // eslint-disable-next-line @next/next/no-img-element -- Native OSM tiles retain standard browser HTTP caching.
            <img
              key={tile.key}
              src={tile.url}
              alt=""
              width={256}
              height={256}
              draggable={false}
              referrerPolicy="strict-origin-when-cross-origin"
              style={{
                left: tile.left,
                top: tile.top,
                visibility:
                  tileStatus[tile.key] === "error" ? "hidden" : undefined,
              }}
              onLoad={() => markTile(tile.key, "ready")}
              onError={() => markTile(tile.key, "error")}
            />
          ))}
        </div>
        {illustration && (
          <div
            className={styles.illustration}
            aria-hidden="true"
            data-austin-artwork=""
            style={illustration}
          />
        )}
        {groups.map((group) => {
          const first = group.points[0]!;
          const cluster = group.points.length > 1;
          const diameter = cluster ? 48 : first.diameter;
          return (
            <button
              key={group.key}
              type="button"
              className={styles.marker}
              style={{
                left: group.x,
                top: group.y,
                width: Math.max(44, diameter),
                height: Math.max(44, diameter),
              }}
              data-map-cluster={cluster ? group.points.length : undefined}
              data-map-point={cluster ? undefined : first.id}
              aria-pressed={cluster ? undefined : first.id === selectedId}
              aria-label={
                cluster
                  ? `Expand cluster of ${group.points.length} opportunities`
                  : `${first.businessName}, ${first.score === null ? "score unavailable" : `score ${first.score}`}`
              }
              title={
                cluster
                  ? `${group.points.length} nearby opportunities`
                  : `${first.businessName} · ${first.address}`
              }
              onClick={() => {
                if (cluster && viewport)
                  move({
                    latitude: group.latitude,
                    longitude: group.longitude,
                    zoom: Math.min(19, viewport.zoom + 2),
                  });
                else onSelect(first.id);
              }}
            >
              <span
                className={styles.core}
                style={{ width: diameter, height: diameter }}
              >
                {cluster ? (
                  <>
                    <strong>{group.points.length}</strong>
                    <small>places</small>
                  </>
                ) : (
                  (first.score ?? "—")
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className={styles.controls} aria-label="Map controls">
        <button
          type="button"
          aria-label="Zoom in"
          disabled={!viewport || viewport.zoom >= 19}
          onClick={() => zoom(1)}
        >
          +
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={!viewport || viewport.zoom <= 2}
          onClick={() => zoom(-1)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Reset map"
          disabled={!viewport}
          onClick={() => setMovedView(null)}
        >
          ↺
        </button>
      </div>
      {selected ? (
        <article
          className={styles.summary}
          aria-label="Selected opportunity summary"
          data-map-summary={selected.id}
        >
          <span className={styles.summarySignal}>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M4 3h16v18l-4-2-4 2-4-2-4 2zM8 8h8M8 12h5" />
            </svg>
            {selected.signal}
          </span>
          <h3 title={selected.businessName}>{selected.businessName}</h3>
          <p className={styles.summaryAddress} title={selected.address}>
            {selected.address || "Source address not provided"}
          </p>
          <div className={styles.summaryActions}>
            <span className={styles.summaryScore}>
              {selected.score === null
                ? "Score unavailable"
                : `${selected.score} · Priority score`}
            </span>
            <button
              type="button"
              data-map-details={selected.id}
              aria-label={`View details for ${selected.businessName} in the opportunity list`}
              onClick={() => onSelect(selected.id)}
            >
              View details <span aria-hidden="true">→</span>
            </button>
          </div>
        </article>
      ) : null}
      {basemapError ? (
        <p
          className={`${styles.notice} ${styles.error} ${selected ? styles.noticeBelowSummary : ""}`}
          role="alert"
        >
          <strong>Basemap unavailable.</strong> Points and the opportunity list
          remain available.
        </p>
      ) : loading ? (
        <p
          className={`${styles.notice} ${selected ? styles.noticeBelowSummary : ""}`}
          role="status"
        >
          Loading map…
        </p>
      ) : null}
      <div className={styles.legend}>
        Larger points indicate higher scores.
        {model.omittedCount
          ? ` ${model.omittedCount} without source evidence or valid coordinates omitted.`
          : ""}
      </div>
      <div className={styles.attribution}>
        {illustration && (
          <>
            <a
              href="https://data.austintexas.gov/"
              target="_blank"
              rel="noopener noreferrer"
            >
              City of Austin
            </a>
            {" · "}
          </>
        )}
        ©{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noopener noreferrer"
        >
          OpenStreetMap
        </a>{" "}
        contributors
      </div>
    </section>
  );
}

// The local overview is drawn on a 4096px Mercator square at zoom 13.
// Keep its anchor on the same grid as the markers, including on resize.
function austinArtwork(
  view: DiscoveryViewport,
  size: { width: number; height: number },
) {
  if (view.zoom < 9 || view.zoom > 13) return null;
  const center = projectDiscoveryPoint(
    view.latitude,
    view.longitude,
    view.zoom,
  );
  const anchor = projectDiscoveryPoint(30.27, -97.74, view.zoom);
  const width = 4096 * 2 ** (view.zoom - 13);
  const left = (size.width - width) / 2 + anchor.x - center.x;
  const top = (size.height - width) / 2 + anchor.y - center.y;
  if (
    left > size.width ||
    top > size.height ||
    left + width < 0 ||
    top + width < 0
  )
    return null;
  return { left, top, width, height: width };
}
