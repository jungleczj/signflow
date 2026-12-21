"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from "react";

import { signatureFileIssue, signatureMessage } from "./signature-model";
import styles from "./signature-capture.module.css";

const CANVAS_WIDTH = 900;
const CANVAS_HEIGHT = 220;
const SIGNATURE_LIBRARY_KEY = "signflow.signature.library.v1";
const SIGNATURE_LIBRARY_EVENT = "signflow:signature-library-changed";
const MAX_SAVED_SIGNATURES = 6;
const SAVE_DEBOUNCE_MS = 700;

export type SignatureSourceKind = "draw" | "upload";

export type SignatureSourceInfo = {
  source: SignatureSourceKind;
  label: string;
};

type SavedSignature = SignatureSourceInfo & {
  id: string;
  dataUrl: string;
  createdAt: string;
};

function readSavedSignatures(): SavedSignature[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(SIGNATURE_LIBRARY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedSignature =>
        typeof item === "object" &&
        item !== null &&
        typeof item.id === "string" &&
        typeof item.dataUrl === "string" &&
        item.dataUrl.startsWith("data:image/") &&
        (item.source === "draw" || item.source === "upload") &&
        typeof item.label === "string" &&
        typeof item.createdAt === "string",
    );
  } catch {
    return [];
  }
}

function savedSignatureLabel(item: SavedSignature): string {
  const kind = item.source === "draw" ? "Handwritten" : "Uploaded";
  const date = new Date(item.createdAt);
  if (Number.isNaN(date.getTime())) return `${kind} · ${item.label}`;
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  return `${kind} · ${date.toLocaleDateString()} ${time}`;
}

export function persistSignature(
  dataUrl: string,
  source: SignatureSourceInfo,
): void {
  if (typeof window === "undefined" || !dataUrl.startsWith("data:image/")) {
    return;
  }
  const current = readSavedSignatures();
  if (current.some((item) => item.dataUrl === dataUrl)) return;
  const next: SavedSignature[] = [
    {
      id: crypto.randomUUID(),
      dataUrl,
      source: source.source,
      label: source.label,
      createdAt: new Date().toISOString(),
    },
    ...current,
  ].slice(0, MAX_SAVED_SIGNATURES);
  try {
    window.localStorage.setItem(SIGNATURE_LIBRARY_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(SIGNATURE_LIBRARY_EVENT));
  } catch {
    // Local signature reuse is best-effort; signing still works without it.
  }
}

export type SignatureCaptureMode = "upload" | "draw" | "both";

export type SignatureCaptureProps = {
  value: string | null;
  onChange: (
    dataUrl: string | null,
    file: File | null,
    source: SignatureSourceInfo | null,
  ) => void;
  mode?: SignatureCaptureMode;
};

type InputMode = SignatureSourceKind;

export function SignatureCapture({
  value,
  onChange,
  mode = "both",
}: SignatureCaptureProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [activeMode, setActiveMode] = useState<InputMode>(() =>
    mode === "upload" ? "upload" : "draw",
  );
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [selectedSavedId, setSelectedSavedId] = useState("");
  const signatureSourceRef = useRef<{ source: InputMode; label: string }>({
    source: "draw",
    label: "Handwritten",
  });

  useEffect(() => {
    if (mode === "upload" || mode === "draw") setActiveMode(mode);
  }, [mode]);

  useEffect(() => {
    const refresh = () => setSavedSignatures(readSavedSignatures());
    refresh();
    window.addEventListener(SIGNATURE_LIBRARY_EVENT, refresh);
    return () => window.removeEventListener(SIGNATURE_LIBRARY_EVENT, refresh);
  }, []);

  useEffect(() => {
    if (!value) {
      setSelectedSavedId("");
      return;
    }
    const timer = window.setTimeout(() => {
      persistSignature(value, { ...signatureSourceRef.current });
      const nextSaved = readSavedSignatures();
      setSavedSignatures(nextSaved);
      const currentSaved = nextSaved.find((item) => item.dataUrl === value);
      if (currentSaved) setSelectedSavedId(currentSaved.id);
    }, SAVE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [value]);

  const resetCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!context) return;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    context.strokeStyle = "#18181b";
    context.lineWidth = 3.4;
    context.lineCap = "round";
    context.lineJoin = "round";
    hasInkRef.current = false;
  }, []);

  useEffect(() => {
    resetCanvas();
  }, [activeMode, resetCanvas]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * CANVAS_WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * CANVAS_HEIGHT,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    const { x, y } = pointFromEvent(event);
    drawingRef.current = true;
    hasInkRef.current = true;
    signatureSourceRef.current = { source: "draw", label: "Handwritten" };
    setSelectedSavedId("");
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 0.01, y + 0.01);
    context.stroke();
    setError(null);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    event.preventDefault();
    const context = canvasRef.current?.getContext("2d");
    if (!context) return;
    const { x, y } = pointFromEvent(event);
    context.lineTo(x, y);
    context.stroke();
  };

  const finishStroke = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!hasInkRef.current) return;
    const dataUrl = canvasRef.current?.toDataURL("image/png") ?? null;
    onChange(dataUrl, null, dataUrl ? { ...signatureSourceRef.current } : null);
    setFileName(null);
  };

  const handleClear = () => {
    resetCanvas();
    setFileName(null);
    setError(null);
    setSelectedSavedId("");
    onChange(null, null, null);
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (!file) return;
    const issue = signatureFileIssue(file);
    if (issue) {
      setError(signatureMessage(issue));
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        signatureSourceRef.current = { source: "upload", label: file.name };
        setSelectedSavedId("");
        onChange(reader.result, file, { ...signatureSourceRef.current });
        setFileName(file.name);
      }
    };
    reader.onerror = () =>
      setError("Could not read that image. Try another file.");
    reader.readAsDataURL(file);
  };

  return (
    <div className={styles.wrapper}>
      {mode === "both" ? (
        <div className={styles.tabs} role="group" aria-label="Signature method">
          <button
            aria-pressed={activeMode === "draw"}
            className={activeMode === "draw" ? styles.tabActive : styles.tab}
            onClick={() => setActiveMode("draw")}
            type="button"
          >
            Draw
          </button>
          <button
            aria-pressed={activeMode === "upload"}
            className={activeMode === "upload" ? styles.tabActive : styles.tab}
            onClick={() => setActiveMode("upload")}
            type="button"
          >
            Upload
          </button>
        </div>
      ) : null}

      {savedSignatures.length ? (
        <label className={styles.savedField}>
          <span>Use a saved signature</span>
          <select
            value={selectedSavedId}
            onChange={(event) => {
              const item = savedSignatures.find(
                (saved) => saved.id === event.target.value,
              );
              if (!item) {
                setSelectedSavedId("");
                return;
              }
              signatureSourceRef.current = {
                source: item.source,
                label: item.label,
              };
              setSelectedSavedId(item.id);
              setFileName(item.source === "upload" ? item.label : null);
              setError(null);
              onChange(item.dataUrl, null, {
                source: item.source,
                label: item.label,
              });
            }}
          >
            <option value="" hidden />
            {savedSignatures.map((item) => (
              <option key={item.id} value={item.id}>
                {savedSignatureLabel(item)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {activeMode === "draw" ? (
        <div className={styles.drawArea}>
          <canvas
            aria-label="Draw your signature here"
            className={styles.canvas}
            height={CANVAS_HEIGHT}
            onPointerCancel={finishStroke}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            ref={canvasRef}
            width={CANVAS_WIDTH}
          />
          <div className={styles.drawActions}>
            <span className={styles.hint}>
              Use your finger, stylus or mouse to sign inside the box.
            </span>
            <button
              className={styles.clearButton}
              onClick={handleClear}
              type="button"
            >
              Clear
            </button>
          </div>
        </div>
      ) : (
        <div className={styles.uploadArea}>
          <label className={styles.uploadButton}>
            Choose signature image
            <input
              accept="image/png,image/jpeg"
              className={styles.fileInput}
              onChange={handleFile}
              type="file"
            />
          </label>
          <span className={styles.hint}>PNG or JPEG, up to 2 MB.</span>
          {fileName ? (
            <span className={styles.fileName}>{fileName}</span>
          ) : null}
        </div>
      )}

      {value ? (
        <div className={styles.preview}>
          <span className={styles.previewLabel}>Signature preview</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="Your signature"
            className={styles.previewImage}
            src={value}
          />
        </div>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
