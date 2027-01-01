"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type Ref,
} from "react";
import {
  createTextLine,
  moveTextLine,
  readTextLines,
  TEXT_FONT_FAMILIES,
  TEXT_DISPLAY_FONT_FAMILIES,
  TEXT_FONT_WEIGHTS,
  type TextLine,
} from "./mockup-text-lines-model";
import styles from "./mockup-text-lines.module.css";
import {
  supportsFilm,
  channelSupport,
  validSupport,
} from "@signflow/vertical-signage/mockup-text-composition";
import { SignToolbar, isFlatSign } from "./mockups/new/sign-toolbar";
import { CabinetPreview, CABINET_TYPE } from "./mockups/new/cabinet-preview";
import { textLinePreviewArtwork } from "./mockup-text-preview";

export type TextLinesEditorHandle = {
  addLine: () => void;
  removeLine: (id: string) => void;
};

type LineCardProps = Readonly<{
  storageKey?: string;
  line: TextLine;
  index: number;
  count: number;
  signTypes: readonly string[];
  disabled: boolean;
  onGenerateLine?: (lineId: string) => void;
  generatingLineId?: string | null;
  onChange: (patch: Partial<TextLine>) => void;
  onDelete: () => void;
  onMove: (index: number) => void;
  onDragLine: (id: string | null) => void;
  onDropLine: (index: number) => void;
}>;

function TextCabinet({
  line,
  storageKey,
  disabled,
}: Pick<LineCardProps, "line" | "storageKey" | "disabled">) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    void textLinePreviewArtwork(line).then(
      (asset) => {
        if (active) setUrl(asset?.assetUrl ?? null);
      },
      () => {
        if (active) setUrl(null);
      },
    );
    return () => {
      active = false;
    };
  }, [line]);
  return (
    <CabinetPreview
      storageKey={`${storageKey}:${line.id}`}
      artworkId={`text-line:${line.id}`}
      artworkUrl={url}
      artworkText={line.text}
      disabled={disabled}
    />
  );
}

export function MockupTextLineCard({
  storageKey,
  line,
  index,
  count,
  signTypes,
  disabled,
  onGenerateLine,
  generatingLineId,
  onChange,
  onDelete,
  onMove,
  onDragLine,
  onDropLine,
}: LineCardProps) {
  const name = `Line ${index + 1}`;
  const isCabinet = line.signType === CABINET_TYPE;
  return (
    <article
      className={styles.card}
      aria-label={name}
      data-line-id={line.id}
      onDragOver={(event) => {
        if (!disabled) event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        if (!disabled) onDropLine(index);
      }}
    >
      <SignToolbar
        id={`text-line:${line.id}`}
        values={line}
        options={signTypes}
        update={onChange}
        text={onChange}
        disabled={disabled}
      />
      <div className={styles.topRow}>
        <button
          type="button"
          className={styles.handle}
          disabled={disabled || count < 2}
          draggable={!disabled && count > 1}
          aria-label={`Reorder line ${index + 1}`}
          aria-keyshortcuts="ArrowUp ArrowDown"
          title="Drag to reorder, or use the up and down arrow keys"
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", line.id);
            onDragLine(line.id);
          }}
          onDragEnd={() => onDragLine(null)}
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            onMove(index + (event.key === "ArrowUp" ? -1 : 1));
          }}
        >
          <span aria-hidden="true">⠿</span>
        </button>
        <span className={styles.lineName}>{name}</span>
        {index === 0 ? <span className={styles.primary}>Primary</span> : null}
        <select
          className={styles.signType}
          aria-label={`${name} sign type`}
          value={line.signType ?? ""}
          disabled={disabled}
          onChange={(event) => {
            const signType = event.target.value || null;
            // A new line needs contrasting ink on the white diffuser.
            onChange(
              signType === CABINET_TYPE &&
                !line.signType &&
                line.faceColor === "#F4F0E6"
                ? { signType, faceColor: "#18232B" }
                : { signType },
            );
          }}
        >
          <option value="">Select a sign type…</option>
          {signTypes.map((type) => (
            <option key={type}>{type}</option>
          ))}
        </select>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.generate}
            aria-label={`Generate mockup for line ${index + 1}`}
            aria-busy={generatingLineId === line.id}
            disabled={
              disabled ||
              Boolean(generatingLineId) ||
              !line.text.trim() ||
              !onGenerateLine
            }
            onClick={() => onGenerateLine?.(line.id)}
          >
            Generate Mockup
          </button>
          <span className={styles.actionSpacer} aria-hidden="true" />
          <button
            type="button"
            className={styles.delete}
            aria-label={`Delete line ${index + 1}`}
            disabled={disabled}
            onClick={onDelete}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              aria-hidden="true"
            >
              <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" />
            </svg>
          </button>
        </div>
      </div>
      <input
        className={styles.textInput}
        aria-label={`${name} text`}
        placeholder="Enter text…"
        value={line.text}
        maxLength={200}
        disabled={disabled}
        style={{
          fontFamily: line.fontFamily,
          fontWeight: line.fontWeight,
          letterSpacing: `${line.spacing}em`,
          WebkitTextStrokeWidth: `${line.outline / 8}px`,
        }}
        onChange={(event) => onChange({ text: event.target.value })}
      />
      <div className={styles.settings}>
        <div className={styles.typography}>
          <div className={styles.label}>Typography</div>
          <select
            aria-label={`${name} font`}
            value={line.fontFamily}
            disabled={disabled}
            onChange={(event) => {
              const fontFamily = event.target.value;
              const displayFont = TEXT_DISPLAY_FONT_FAMILIES.some(
                (font) => font === fontFamily,
              );
              onChange({
                fontFamily,
                ...(displayFont ? { fontWeight: 400 } : {}),
              });
            }}
          >
            {TEXT_FONT_FAMILIES.map((font) => (
              <option key={font}>{font}</option>
            ))}
          </select>
          <div
            className={styles.weights}
            role="group"
            aria-label={`${name} font weight`}
          >
            {TEXT_FONT_WEIGHTS.map(({ label, value }) => (
              <button
                type="button"
                key={value}
                aria-label={`${name} font weight ${value}`}
                aria-pressed={line.fontWeight === value}
                disabled={
                  disabled ||
                  (value !== 400 &&
                    TEXT_DISPLAY_FONT_FAMILIES.some(
                      (font) => font === line.fontFamily,
                    ))
                }
                onClick={() => onChange({ fontWeight: value })}
              >
                {label}
              </button>
            ))}
          </div>
          <label className={styles.slider}>
            <span>Outline</span>
            <input
              aria-label={`${name} outline`}
              type="range"
              min="0"
              max="10"
              step="0.5"
              value={line.outline}
              disabled={disabled}
              onChange={(event) =>
                onChange({ outline: Number(event.target.value) })
              }
            />
            <output>{line.outline}</output>
          </label>
          <label className={styles.slider}>
            <span>Spacing</span>
            <input
              aria-label={`${name} spacing`}
              type="range"
              min="-0.05"
              max="0.15"
              step="0.01"
              value={line.spacing}
              disabled={disabled}
              onChange={(event) =>
                onChange({ spacing: Number(event.target.value) })
              }
            />
            <output>{line.spacing.toFixed(2)}</output>
          </label>
        </div>
        {isCabinet || isFlatSign(line.signType) ? (
          <label className={styles.label}>
            Artwork color
            <input
              type="color"
              aria-label={`${name} Face color`}
              disabled={disabled}
              value={line.faceColor}
              onChange={(event) =>
                onChange({ faceColor: event.target.value.toUpperCase() })
              }
            />
          </label>
        ) : (
          <div className={styles.fabrication}>
            <div className={styles.label}>Fabrication</div>
            <>
              <div className={styles.fabricationOptions}>
                {(
                  [
                    [
                      "lighting",
                      "Lighting",
                      ["Front-lit", "Halo", "Combination", "Non-illuminated"],
                    ],
                    [
                      "mount",
                      "Mount",
                      ["Flush Mount", "Raceway Mount", "Backer Mount"],
                    ],
                    [
                      "material",
                      "Material",
                      ["Acrylic", "Polycarbonate", "Aluminum"],
                    ],
                  ] as const
                ).map(([key, label, options]) => (
                  <label key={key}>
                    <span className={styles.srOnly}>{label}</span>
                    <select
                      aria-label={`${name} ${label.toLowerCase()}`}
                      value={line[key]}
                      disabled={disabled}
                      onChange={(event) =>
                        onChange({ [key]: event.target.value })
                      }
                    >
                      {options.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className={styles.colors}>
                {(
                  [
                    ["faceColor", "Face"],
                    ["returnColor", "Return"],
                    ["ledColor", "LED"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key}>
                    <span>{label}</span>
                    <input
                      type="color"
                      aria-label={`${name} ${label} color`}
                      value={line[key]}
                      disabled={disabled}
                      onChange={(event) =>
                        onChange({ [key]: event.target.value.toUpperCase() })
                      }
                    />
                    <span>{line[key]}</span>
                  </label>
                ))}
              </div>
            </>
          </div>
        )}
        {isCabinet && (
          <TextCabinet
            storageKey={storageKey}
            line={line}
            disabled={disabled}
          />
        )}
      </div>
    </article>
  );
}

export function MockupTextLinesEditor({
  storageKey,
  signTypes,
  disabled = false,
  onGenerateLine,
  generatingLineId,
  editorRef,
  onChange,
  savedSnapshot,
}: Readonly<{
  storageKey: string;
  signTypes: readonly string[];
  disabled?: boolean;
  onGenerateLine?: (lineId: string) => void;
  generatingLineId?: string | null;
  editorRef?: Ref<TextLinesEditorHandle>;
  onChange?: (lines: readonly TextLine[]) => void;
  savedSnapshot?: Readonly<{
    generationId: string;
    lines: readonly TextLine[];
  }>;
}>) {
  const [lines, setLines] = useState<TextLine[]>([]);
  const hadStoredDraft = useRef(false);
  const edited = useRef(false);
  const restoredSnapshot = useRef<string | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [storageFailed, setStorageFailed] = useState(false);
  const root = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const draggedLine = useRef<string | null>(null);
  const focusLine = (id: string, handle = false) =>
    requestAnimationFrame(() => {
      const cards =
        root.current?.querySelectorAll<HTMLElement>("[data-line-id]");
      const card = Array.from(cards ?? []).find(
        (element) => element.dataset.lineId === id,
      );
      card?.querySelector<HTMLElement>(handle ? "button" : "input")?.focus();
    });
  useEffect(() => {
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
      hadStoredDraft.current = storage.getItem(storageKey) !== null;
    } catch {
      setStorageFailed(true);
    }
    setLines(readTextLines(storage, storageKey));
    setLoadedFor(storageKey);
  }, [storageKey]);
  useEffect(() => {
    if (loadedFor !== storageKey) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(lines));
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
    onChange?.(lines);
  }, [lines, loadedFor, onChange, storageKey]);
  useEffect(() => {
    if (
      loadedFor !== storageKey ||
      !savedSnapshot ||
      edited.current ||
      hadStoredDraft.current ||
      restoredSnapshot.current === savedSnapshot.generationId
    )
      return;
    restoredSnapshot.current = savedSnapshot.generationId;
    setLines(savedSnapshot.lines.map((line) => ({ ...line })));
  }, [loadedFor, savedSnapshot, storageKey]);
  function addLine() {
    if (disabled || loadedFor !== storageKey || lines.length >= 20) return;
    edited.current = true;
    const line = createTextLine(crypto.randomUUID());
    setLines((current) => [...current, line]);
    setNotice(`Line ${lines.length + 1} added`);
    focusLine(line.id);
  }
  function removeLine(id: string) {
    if (disabled) return;
    const index = lines.findIndex((line) => line.id === id);
    if (index < 0) return;
    edited.current = true;
    const remaining = lines.filter((line) => line.id !== id);
    setLines(remaining);
    setNotice(`Line ${index + 1} deleted`);
    const next = remaining[Math.min(index, remaining.length - 1)];
    if (next) focusLine(next.id);
    else requestAnimationFrame(() => addButton.current?.focus());
  }
  function moveLine(id: string, index: number) {
    if (disabled) return;
    edited.current = true;
    setLines((current) => moveTextLine(current, id, index));
    setNotice(
      `Line moved to position ${Math.min(lines.length, Math.max(1, index + 1))}`,
    );
    focusLine(id, true);
  }
  useImperativeHandle(editorRef, () => ({ addLine, removeLine }));
  return (
    <section ref={root} className={styles.editor} aria-label="Text Lines">
      <div className={styles.header}>
        <strong>Text Lines</strong>
        <button
          ref={addButton}
          type="button"
          onClick={addLine}
          disabled={disabled || loadedFor !== storageKey || lines.length >= 20}
        >
          + Add Line
        </button>
      </div>
      {loadedFor === storageKey
        ? lines.map((line, index) => (
            <MockupTextLineCard
              key={line.id}
              storageKey={storageKey}
              line={line}
              index={index}
              count={lines.length}
              signTypes={signTypes}
              disabled={disabled}
              onGenerateLine={onGenerateLine}
              generatingLineId={generatingLineId}
              onChange={(patch) => {
                edited.current = true;
                setLines((current) =>
                  current.map((item) => {
                    if (item.id !== line.id) return item;
                    const next = { ...item, ...patch };
                    if (next.stackSpacing === undefined)
                      delete next.stackSpacing;
                    if (!supportsFilm(next.signType)) delete next.film;
                    if (
                      patch.signType !== undefined ||
                      patch.mount !== undefined
                    ) {
                      if (
                        !validSupport(next.support, next.signType, next.mount)
                      )
                        next.support = channelSupport(
                          next.signType,
                          next.mount,
                        );
                      if (!next.support) delete next.support;
                    }
                    return next;
                  }),
                );
              }}
              onDelete={() => removeLine(line.id)}
              onMove={(to) => moveLine(line.id, to)}
              onDragLine={(id) => {
                draggedLine.current = id;
              }}
              onDropLine={(to) => {
                if (draggedLine.current) moveLine(draggedLine.current, to);
                draggedLine.current = null;
              }}
            />
          ))
        : null}
      {lines.length && !storageFailed ? (
        <p className={styles.draftNote}>
          Text preview · Draft saved in this browser
        </p>
      ) : null}
      {storageFailed ? (
        <p className={styles.draftNote} role="status">
          Browser storage is unavailable. Keep this page open to retain your
          text draft.
        </p>
      ) : null}
      <span className={styles.srOnly} role="status" aria-live="polite">
        {notice}
      </span>
    </section>
  );
}
