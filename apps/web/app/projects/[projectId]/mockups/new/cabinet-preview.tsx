"use client";

import * as React from "react";
import { NightRequest } from "./sign-toolbar";
import { ResizeLoupe } from "./resize-loupe";
import {
  CabinetDrawing,
  type CabinetLayer,
  type CabinetTarget,
} from "./cabinet-drawing";
import {
  DEFAULT_CABINET,
  cabinetError,
  cabinetSpec,
  cabinetQuantities,
  type CabinetDraft,
} from "./cabinet-draft";
import styles from "./cabinet-preview.module.css";

export const CABINET_TYPE = "Cabinet/Lightbox Sign";
export const CabinetSnapshots = React.createContext<
  ReadonlyMap<string, CabinetDraft>
>(new Map());
export const CabinetCanvas = React.createContext<
  ((id: string, layer: CabinetLayer | null) => void) | null
>(null);

type Props = {
  storageKey: string;
  artworkId?: string;
  artworkUrl?: string | null;
  artworkText?: string;
  disabled?: boolean;
};

const fmt = (n: number) => Number(n.toFixed(3));
type NumberKey = {
  [K in keyof CabinetDraft]-?: CabinetDraft[K] extends number ? K : never;
}[keyof CabinetDraft];

function readDraft(raw: string | null): CabinetDraft {
  if (!raw) return DEFAULT_CABINET;
  const parsed = JSON.parse(raw);
  const draft = Object.fromEntries(
    Object.entries(DEFAULT_CABINET).map(([key, initial]) => {
      const item = parsed?.[key];
      return [key, typeof item === typeof initial ? item : initial];
    }),
  ) as CabinetDraft;
  if (parsed.mode === "face-replacement") draft.mode = parsed.mode;
  if (typeof parsed.faceColor === "string") draft.faceColor = parsed.faceColor;
  if (cabinetError(draft)) throw new Error("Invalid cabinet draft");
  return draft;
}

export function CabinetPreview({ storageKey, ...props }: Props) {
  return (
    <CabinetEditor
      key={storageKey}
      storageKey={`signflow:cabinet:v1:${storageKey}`}
      {...props}
    />
  );
}

function CabinetEditor({
  storageKey,
  artworkId,
  artworkUrl,
  artworkText,
  disabled,
}: Props) {
  const saved = React.useContext(CabinetSnapshots).get(artworkId ?? "");
  const [value, setValue] = React.useState(saved ?? DEFAULT_CABINET);
  const [handle, setHandle] = React.useState<Element | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [target, setTarget] = React.useState<CabinetTarget>("group");
  const [artworkAspect, setArtworkAspect] = React.useState(3);
  const nightRequest = React.useContext(NightRequest);
  const previousBody = React.useRef<CabinetDraft | null>(null);
  const replacing = value.mode === "face-replacement";
  const select = React.useCallback(
    (next: CabinetTarget) => {
      setTarget(next);
      try {
        window.localStorage.setItem(storageKey + ":target", next);
      } catch {
        /* The active selection still works in memory. */
      }
    },
    [storageKey],
  );
  React.useEffect(() => {
    if (!artworkUrl) {
      setArtworkAspect(Math.max(1, (artworkText?.length ?? 1) * 0.72));
      return;
    }
    const image = new Image();
    image.onload = () => {
      if (image.naturalHeight)
        setArtworkAspect(image.naturalWidth / image.naturalHeight);
    };
    image.src = artworkUrl;
    return () => {
      image.onload = null;
    };
  }, [artworkUrl, artworkText]);
  const [night, setNight] = React.useState(false);
  const [guide, setGuide] = React.useState(false);
  const drag = React.useRef<{
    id: number;
    x: number;
    y: number;
    scale: number;
    startX: number;
    startY: number;
    width: number;
    height: number;
    side: string | null;
  } | null>(null);
  const [warning, setWarning] = React.useState("");
  const publish = React.useContext(CabinetCanvas);
  const error = cabinetError(value);
  const q = error ? null : cabinetQuantities(value);

  React.useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const focus = window.localStorage.getItem(storageKey + ":target");
      setTarget(focus === "face" || focus === "box" ? focus : "group");
      setValue(raw ? readDraft(raw) : (saved ?? DEFAULT_CABINET));
    } catch {
      setValue(saved ?? DEFAULT_CABINET);
      setWarning("Could not read the local draft. Check the cabinet settings.");
    }
    setLoaded(true);
  }, [storageKey, saved]);

  const edit = React.useCallback(
    (change: Partial<CabinetDraft>) => {
      const next = { ...value, ...change };
      if (change.mode === undefined && "mode" in change) delete next.mode;
      setValue(next);
      if (cabinetError(next)) return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
        setWarning("");
      } catch {
        setWarning(
          "Browser storage unavailable. Changes only last until you leave.",
        );
      }
    },
    [storageKey, value],
  );

  const replaceFace = React.useCallback(
    (enabled: boolean) => {
      if (enabled === replacing || disabled) return;
      if (enabled) {
        nightRequest?.current?.();
        previousBody.current = value;
        edit({
          ...cabinetSpec({
            ...value,
            mode: "face-replacement",
            light: "internal",
          }).cabinet,
        });
      } else {
        const old = previousBody.current ?? DEFAULT_CABINET;
        edit({
          ...old,
          mode: undefined,
          width: value.width,
          height: value.height,
          trim: Math.min(old.trim, Math.min(value.width, value.height) / 4),
          artX: value.artX,
          artY: value.artY,
          artScale: value.artScale,
          faceColor: value.faceColor,
          material: value.material,
          light: value.light,
        });
      }
      select("group");
    },
    [value, edit, disabled, replacing, select, nightRequest],
  );
  React.useEffect(() => {
    if (!publish || !artworkId || !loaded) return;
    publish(
      artworkId,
      error
        ? null
        : {
            value,
            night,
            target,
            select,
            replaceFace,
            artworkAspect,
            edit: disabled ? undefined : edit,
          },
    );
    return () => publish(artworkId, null);
  }, [
    artworkId,
    disabled,
    edit,
    error,
    loaded,
    night,
    publish,
    value,
    target,
    select,
    replaceFace,
    artworkAspect,
  ]);

  function number(key: NumberKey, label: string, name = label) {
    return (
      <label>
        {label}
        <input
          type="number"
          step="any"
          aria-label={name}
          value={Number.isFinite(value[key]) ? value[key] : ""}
          onChange={(event) =>
            edit({ [key]: event.currentTarget.valueAsNumber })
          }
        />
      </label>
    );
  }
  function color(key: "bodyColor" | "trimColor" | "mountColor", label: string) {
    return (
      <label>
        {label}
        <input
          type="color"
          value={value[key]}
          onChange={(event) => edit({ [key]: event.target.value })}
        />
      </label>
    );
  }
  const rail = value.mount === "raceway";
  function moveFace(x: number, y: number) {
    const position = (n: number) =>
      Math.min(50, Math.max(-50, Math.round(n * 10) / 10));
    edit({ artX: position(x), artY: position(y) });
  }
  return (
    <section className={styles.panel} aria-label="Cabinet preview">
      <div className={styles.heading}>
        <strong>{replacing ? "Cabinet face" : "Cabinet"}</strong>
        <div
          className={styles.switcher}
          role="group"
          aria-label="Cabinet selection"
        >
          {target !== "group" && (
            <>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={target === "face"}
                onClick={() => select("face")}
              >
                {artworkText !== undefined ? "Text" : "Artwork"}
              </button>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={target === "box"}
                onClick={() => select("box")}
              >
                Cabinet
              </button>
            </>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={() => select(target === "group" ? "face" : "group")}
          >
            {target === "group" ? "Ungroup" : "Group"}
          </button>
        </div>
        <div className={styles.switcher}>
          {["Day", "Night"].map((label, index) => (
            <button
              key={label}
              type="button"
              aria-pressed={night === Boolean(index)}
              onClick={() => setNight(Boolean(index))}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.layout}>
        <div className={styles.review}>
          {q ? (
            <>
              <div
                className={styles.drawing}
                data-night={night}
                data-resize-scene=""
              >
                <div
                  className={styles.front}
                  onPointerDown={(event) => {
                    if (disabled || event.button !== 0 || !event.isPrimary)
                      return;
                    const svg = event.currentTarget.querySelector("svg");
                    const scale = svg?.getScreenCTM()?.a;
                    if (!scale || !svg?.contains(event.target as Node)) return;
                    const edge = (event.target as Element).closest(
                      "[data-cabinet-handle]",
                    );
                    if (!edge && target === "group") return;
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setHandle(edge);
                    drag.current = {
                      id: event.pointerId,
                      x: event.clientX,
                      y: event.clientY,
                      scale,
                      startX: value.artX,
                      startY: value.artY,
                      width: value.width,
                      height: value.height,
                      side: edge?.getAttribute("data-cabinet-handle") ?? null,
                    };
                    if (!edge) setGuide(true);
                  }}
                  onPointerMove={(event) => {
                    const start = drag.current;
                    if (disabled || !start || start.id !== event.pointerId)
                      return;
                    if (start.side) {
                      const horizontal =
                        start.side === "left" || start.side === "right";
                      const sign =
                        start.side === "top" || start.side === "left" ? -1 : 1;
                      const delta = horizontal
                        ? event.clientX - start.x
                        : event.clientY - start.y;
                      const axis = horizontal ? "width" : "height";
                      const length = Math.max(
                        (Math.floor(20 * value.trim) + 1) / 10,
                        Math.round(
                          (start[axis] + (sign * 2 * delta) / start.scale) * 10,
                        ) / 10,
                      );
                      if (!cabinetError({ ...value, [axis]: length }))
                        edit({ [axis]: length });
                      return;
                    }
                    moveFace(
                      start.startX +
                        ((target === "box" ? -100 : 100) *
                          (event.clientX - start.x)) /
                          start.scale /
                          q.openingWidth,
                      start.startY +
                        ((target === "box" ? -100 : 100) *
                          (event.clientY - start.y)) /
                          start.scale /
                          q.openingHeight,
                    );
                  }}
                  onLostPointerCapture={() => {
                    drag.current = null;
                    setHandle(null);
                  }}
                >
                  <span>
                    {target === "face"
                      ? "Front · Drag artwork"
                      : target === "box"
                        ? "Front · Drag cabinet"
                        : "Front · Drag edges to resize"}
                  </span>
                  {handle && <ResizeLoupe handle={handle} />}
                  <CabinetDrawing
                    value={value}
                    handles={!disabled}
                    guide={guide}
                    night={night}
                    artworkUrl={artworkUrl}
                    artworkText={artworkText}
                  />
                </div>
                <div>
                  {replacing ? (
                    <span>Existing shell</span>
                  ) : (
                    <>
                      <span>Section</span>
                      <CabinetDrawing value={value} night={night} section />
                    </>
                  )}
                </div>
              </div>
              <dl className={styles.totals}>
                <div>
                  <dt>Clear opening</dt>
                  <dd data-testid="cabinet-opening">
                    {fmt(q.openingWidth)} × {fmt(q.openingHeight)} in
                  </dd>
                </div>
                {!replacing && (
                  <div>
                    <dt>Projection</dt>
                    <dd>{fmt(q.projection)} in</dd>
                  </div>
                )}
                <div>
                  <dt>{value.material} face</dt>
                  <dd>{q.faceSqFt.toFixed(2)} ft²</dd>
                </div>
                {!replacing && (
                  <div>
                    <dt>
                      {rail
                        ? "Raceway"
                        : value.mount === "backer"
                          ? "Backer"
                          : "Mount"}
                    </dt>
                    <dd>
                      {rail
                        ? fmt(q.railFt) + " ft"
                        : value.mount === "backer"
                          ? q.boardSqFt.toFixed(2) + " ft²"
                          : "Flush"}
                    </dd>
                  </div>
                )}
              </dl>
            </>
          ) : (
            <p role="alert" className={styles.error}>
              {error} Draft not saved.
            </p>
          )}
          <div className={styles.note}>Visual only · Not a quote</div>
          {warning && <p role="status">{warning}</p>}
        </div>
        <fieldset disabled={disabled} className={styles.controls}>
          <legend>{replacing ? "Face · in" : "Body · in"}</legend>
          <label className={styles.mount}>
            Scope
            <select
              aria-label="Cabinet scope"
              value={replacing ? "face" : "new"}
              disabled={Boolean(error)}
              onChange={(e) => replaceFace(e.target.value === "face")}
            >
              <option value="new">New cabinet</option>
              <option value="face">Face replacement</option>
            </select>
          </label>
          <div className={styles.grid}>
            {number("width", "Width", "Cabinet width")}
            {number("height", "Height", "Cabinet height")}
            {!replacing && (
              <>
                {number("depth", "Depth")}
                {number("trim", "Retainer")}
                {color("bodyColor", "Body color")}
                {color("trimColor", "Trim color")}
              </>
            )}
            <label>
              Face color
              <input
                type="color"
                value={value.faceColor ?? "#ffffff"}
                onChange={(e) => edit({ faceColor: e.target.value })}
              />
            </label>
          </div>
          <div className={styles.heading}>
            <strong>Face artwork</strong>
            <button
              type="button"
              aria-pressed={guide}
              onClick={() => setGuide(!guide)}
            >
              Opening guide
            </button>
            <button
              type="button"
              onClick={() => edit({ artScale: 100, artX: 0, artY: 0 })}
            >
              Reset artwork
            </button>
          </div>
          <div className={styles.pair}>
            <label>
              Material
              <select
                aria-label="Material"
                value={value.material}
                onChange={(e) =>
                  edit({ material: e.target.value as CabinetDraft["material"] })
                }
              >
                <option>Acrylic</option>
                <option>Polycarbonate</option>
              </select>
            </label>
            <label>
              Lighting
              <select
                aria-label="Lighting"
                value={value.light}
                onChange={(e) =>
                  edit({ light: e.target.value as CabinetDraft["light"] })
                }
              >
                <option value="internal">Internal LED</option>
                <option value="off">Off</option>
              </select>
            </label>
          </div>
          <div className={styles.grid}>
            {number("artScale", "Scale %", "Artwork scale")}
            {number("artX", "X %", "Artwork X")}
            {number("artY", "Y %", "Artwork Y")}
          </div>
          {!replacing && (
            <label className={styles.mount}>
              Mount
              <select
                aria-label="Mount"
                value={value.mount}
                onChange={(e) =>
                  edit({ mount: e.target.value as CabinetDraft["mount"] })
                }
              >
                <option value="flush">Flush Mount</option>
                <option value="raceway">Raceway Mount</option>
                <option value="backer">Backer Mount</option>
              </select>
            </label>
          )}
          {value.mount !== "flush" && (
            <div className={styles.grid}>
              {rail ? (
                <>
                  {number("railWidth", "Length", "Rail length")}
                  {number("railHeight", "Height", "Rail height")}
                  {number("railDepth", "Depth", "Rail depth")}
                </>
              ) : (
                <>
                  {number("boardWidth", "Width", "Backer width")}
                  {number("boardHeight", "Height", "Backer height")}
                  {number("boardDepth", "Thickness", "Backer thickness")}
                </>
              )}
              {color("mountColor", rail ? "Rail color" : "Board color")}
              {number("mountX", "X offset")}
              {number("mountY", "Y offset")}
            </div>
          )}
        </fieldset>
      </div>
    </section>
  );
}
