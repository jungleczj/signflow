"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import styles from "./project-mockup-composition.module.css";
import {
  MockupTextLinesEditor,
  type TextLinesEditorHandle,
} from "./mockup-text-lines";
import { textLinesStorageKey } from "./mockup-text-lines-model";
import type { MockupAsset } from "../../../src/lib/projects/mockup-read-model";
import { useMockupCompositionPreferences } from "./mockup-composition-preferences";
import {
  browserPhotoArtworkSelectionStorage,
  persistPhotoArtworkSelection,
  readPhotoArtworkSelection,
  removePhotoArtworkAssignment,
} from "./photo-artwork-selection";
import { ArtworkLibraryPickerDialog } from "./mockups/new/artwork-library-picker-dialog";
import { CabinetPreview, CABINET_TYPE } from "./mockups/new/cabinet-preview";

export function MockupOptionPicker({
  label,
  options,
  defaultValue,
  onChange,
}: Readonly<{
  label: string;
  options: readonly string[];
  defaultValue: string;
  onChange?: (value: string) => void;
}>) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);

  useEffect(() => setValue(defaultValue), [defaultValue]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    const onOtherPickerOpen = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mockup-option-picker-open", onOtherPickerOpen);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener(
        "mockup-option-picker-open",
        onOtherPickerOpen,
      );
    };
  }, [id, open]);

  const showMenu = (focusSelected = false) => {
    setOpen(true);
    document.dispatchEvent(
      new CustomEvent("mockup-option-picker-open", { detail: id }),
    );
    if (focusSelected) {
      const selectedIndex = Math.max(0, options.indexOf(value));
      requestAnimationFrame(() => optionRefs.current[selectedIndex]?.focus());
    }
  };

  return (
    <div className={styles.optionPicker} ref={root}>
      <button
        ref={trigger}
        type="button"
        className={styles.signType}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`mockup-options-${id}`}
        onClick={() => {
          if (open) setOpen(false);
          else showMenu();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            showMenu(true);
          }
        }}
      >
        {value}
        <span className={styles.chevron} aria-hidden="true" />
      </button>
      {open ? (
        <div
          className={styles.optionMenu}
          id={`mockup-options-${id}`}
          role="listbox"
          aria-label={label}
        >
          {options.map((option, index) => (
            <button
              key={option}
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              type="button"
              role="option"
              aria-selected={value === option}
              className={styles.optionItem}
              onKeyDown={(event) => {
                const current = options.indexOf(option);
                const next =
                  event.key === "ArrowDown"
                    ? (current + 1) % options.length
                    : event.key === "ArrowUp"
                      ? (current - 1 + options.length) % options.length
                      : event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? options.length - 1
                          : -1;
                if (next >= 0) {
                  event.preventDefault();
                  optionRefs.current[next]?.focus();
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setOpen(false);
                  trigger.current?.focus();
                }
              }}
              onClick={() => {
                setValue(option);
                onChange?.(option);
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <span>{option.replace(/\s+\(Beta\)$/, "")}</span>
              {option.endsWith("(Beta)") ? (
                <span className={styles.betaBadge}>Beta</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export const SIGN_TYPE_OPTIONS = [
  "Channel Letters",
  "Channel Shape (Beta)",
  "Cabinet/Lightbox Sign",
  "Dimensional Letters",
  "Vinyl (Beta)",
  "Monument Sign (Beta)",
  "Pylon Sign (Beta)",
  "Vehicle Wrap (Beta)",
  "Window Graphics (Beta)",
  "Wall Mural (Beta)",
  "Banner (Beta)",
  "Blade Sign (Beta)",
] as const;

export const LIGHTING_OPTIONS = [
  "Front-lit",
  "Halo",
  "Combination",
  "Non-illuminated",
] as const;

export const MOUNT_OPTIONS = [
  "Flush Mount",
  "Raceway Mount",
  "Backer Mount",
] as const;

export const MATERIAL_OPTIONS = [
  "Acrylic",
  "Polycarbonate",
  "Aluminum",
] as const;

export function MockupSwitch({
  label,
  defaultChecked = false,
  onChange,
}: Readonly<{
  label: string;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
}>) {
  const [checked, setChecked] = useState(defaultChecked);
  useEffect(() => setChecked(defaultChecked), [defaultChecked]);
  return (
    <button
      className={styles.fabricationToggle}
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() =>
        setChecked((current) => {
          const next = !current;
          onChange?.(next);
          return next;
        })
      }
    >
      <i aria-hidden="true" />
    </button>
  );
}

export function MockupColorPicker({
  label,
  defaultValue,
  onChange,
}: Readonly<{
  label: string;
  defaultValue: string;
  onChange?: (value: string) => void;
}>) {
  const [value, setValue] = useState(defaultValue);
  useEffect(() => setValue(defaultValue), [defaultValue]);
  return (
    <label className={styles.colorPicker}>
      <span className={styles.srOnly}>{label}</span>
      <span className={styles.colorSwatch} style={{ backgroundColor: value }} />
      <input
        aria-label={label}
        type="color"
        value={value}
        onChange={(event) => {
          const nextValue = event.target.value.toUpperCase();
          setValue(nextValue);
          onChange?.(nextValue);
        }}
      />
      <span className={styles.colorValue}>{value}</span>
    </label>
  );
}

export function MockupSourcePicker({
  label,
  name,
  defaultValue = "ARTWORK",
  onChange,
}: Readonly<{
  label: string;
  name: string;
  defaultValue?: "ARTWORK" | "CUSTOM";
  onChange?: (value: "ARTWORK" | "CUSTOM") => void;
}>) {
  const [source, setSource] = useState(defaultValue);
  useEffect(() => setSource(defaultValue), [defaultValue]);
  return (
    <span className={styles.artworkSource} role="radiogroup" aria-label={label}>
      {(
        [
          ["ARTWORK", "From artwork"],
          ["CUSTOM", "Custom color"],
        ] as const
      ).map(([value, text]) => (
        <label key={value}>
          <input
            type="radio"
            name={name}
            value={value}
            checked={source === value}
            onChange={() => {
              setSource(value);
              onChange?.(value);
            }}
          />
          {text}
        </label>
      ))}
    </span>
  );
}

export function ProjectMockupComposition({
  projectId,
  signId,
  photoVersionId,
  signName,
  artworks,
  signType,
  faceColor,
  onFaceColorChange,
  raceway,
  onRacewayChange,
  nightView,
  onNightViewChange,
  busy,
  onUpload,
  onGenerate,
}: Readonly<{
  projectId: string;
  signId: string;
  photoVersionId: string;
  signName: string;
  artworks: readonly MockupAsset[];
  signType: string | null;
  faceColor: string;
  onFaceColorChange: (value: string) => void;
  raceway: boolean;
  onRacewayChange: (value: boolean) => void;
  nightView: boolean;
  onNightViewChange: (value: boolean) => void;
  busy: boolean;
  onUpload: (
    file: File,
    mode: "replace" | "append",
    photoVersionId: string,
  ) => Promise<string | null>;
  onGenerate: () => void;
}>) {
  const [activeArtworkIds, setActiveArtworkIds] = useState<string[]>(() =>
    artworks[0] ? [artworks[0].id] : [],
  );
  const [selectionLoadedForKey, setSelectionLoadedForKey] = useState<
    string | null
  >(null);
  const appendInput = useRef<HTMLInputElement>(null);
  const textEditor = useRef<TextLinesEditorHandle>(null);
  const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
  const selectionKey = `signflow:mockup-artworks:${projectId}:${signId}:${photoVersionId}`;
  const { preferences, update, updateColor } = useMockupCompositionPreferences(
    projectId,
    {
      faceColor,
      mount: raceway ? "Raceway Mount" : "Flush Mount",
      nightView,
    },
  );

  useEffect(() => {
    try {
      setActiveArtworkIds(
        readPhotoArtworkSelection(
          browserPhotoArtworkSelectionStorage(),
          selectionKey,
          artworks.map((artwork) => artwork.id),
        ),
      );
    } catch {
      setActiveArtworkIds(artworks[0] ? [artworks[0].id] : []);
    }
    setSelectionLoadedForKey(selectionKey);
  }, [artworks, selectionKey]);

  useEffect(() => {
    if (selectionLoadedForKey !== selectionKey) return;
    persistPhotoArtworkSelection(
      browserPhotoArtworkSelectionStorage(),
      selectionKey,
      activeArtworkIds,
    );
  }, [activeArtworkIds, selectionKey, selectionLoadedForKey]);

  useEffect(() => {
    const available = new Set(artworks.map((artwork) => artwork.id));
    setActiveArtworkIds((current) => {
      const retained = current.filter((id) => available.has(id));
      return retained;
    });
  }, [artworks]);

  async function uploadArtwork(file: File, mode: "replace" | "append") {
    const assetId = await onUpload(file, mode, photoVersionId);
    if (!assetId) return;
    setActiveArtworkIds((current) =>
      mode === "replace" ? [assetId] : [...current, assetId],
    );
  }

  const activeArtworks = artworks.filter((artwork) =>
    activeArtworkIds.includes(artwork.id),
  );
  const hasArtwork = activeArtworks.length > 0;

  function removeArtworkFromCurrentPhoto(artworkId: string) {
    const next = removePhotoArtworkAssignment(
      browserPhotoArtworkSelectionStorage(),
      selectionKey,
      activeArtworkIds,
      artworkId,
    );
    setActiveArtworkIds(next);
  }

  return (
    <div className={styles.belowCanvas}>
      <section className={styles.composition} aria-label="Composition">
        <h2>Composition</h2>
        {hasArtwork ? (
          <div>
            <div className={styles.sectionLabel}>Artwork</div>
            {activeArtworks.map((artwork) => (
              <div className={styles.artworkCard} key={artwork.id}>
                <div className={styles.artworkTopRow}>
                  <div className={styles.identity}>
                    <span className={styles.thumbnail}>
                      <Image
                        unoptimized
                        fill
                        sizes="52px"
                        src={artwork.assetUrl}
                        alt={`${signName} artwork`}
                      />
                    </span>
                    <MockupOptionPicker
                      label="Sign type"
                      options={SIGN_TYPE_OPTIONS}
                      defaultValue={
                        preferences.signType ?? signType ?? "Channel Letters"
                      }
                      onChange={(value) => update("signType", value)}
                    />
                  </div>
                  <div className={styles.artworkActions}>
                    <button
                      type="button"
                      title="Crop controls are not available yet"
                    >
                      Crop / Position
                    </button>
                    <button
                      type="button"
                      aria-label="Remove artwork"
                      title="Remove artwork from the current photo"
                      onClick={() => removeArtworkFromCurrentPhoto(artwork.id)}
                    >
                      ×
                    </button>
                  </div>
                </div>
                <p className={styles.dimensions}>
                  {artwork.widthPixels && artwork.heightPixels
                    ? `${artwork.widthPixels} × ${artwork.heightPixels} px`
                    : `Artwork for ${signName}`}
                </p>
                {preferences.signType === CABINET_TYPE ? (
                  <CabinetPreview
                    storageKey={`${projectId}:${signId}:${photoVersionId}:artwork:${artwork.id}`}
                    artworkUrl={artwork.assetUrl}
                    disabled={busy}
                  />
                ) : <div className={styles.fabrication}>
                  <div className={styles.sectionLabel}>Fabrication</div>
                  <div className={styles.selectors}>
                    <MockupOptionPicker
                      label="Lighting"
                      options={LIGHTING_OPTIONS}
                      defaultValue={preferences.lighting}
                      onChange={(value) => update("lighting", value)}
                    />
                    <MockupOptionPicker
                      label="Mount"
                      options={MOUNT_OPTIONS}
                      defaultValue={preferences.mount}
                      onChange={(value) => {
                        update("mount", value);
                        onRacewayChange(value === "Raceway Mount");
                      }}
                    />
                    <MockupOptionPicker
                      label="Material"
                      options={MATERIAL_OPTIONS}
                      defaultValue={preferences.material}
                      onChange={(value) => update("material", value)}
                    />
                  </div>
                  <div className={styles.fabricationGrid}>
                    <div className={styles.fabricationCard}>
                      <MockupSwitch
                        label="Face fabrication"
                        defaultChecked={preferences.faceEnabled}
                        onChange={(value) => update("faceEnabled", value)}
                      />
                      <span className={styles.fabricationCopy}>
                        <strong>Face</strong>
                        <MockupSourcePicker
                          label="Face color source"
                          name="face-source"
                          defaultValue={preferences.faceSource}
                          onChange={(value) => update("faceSource", value)}
                        />
                      </span>
                      <MockupColorPicker
                        label="Face color"
                        defaultValue={preferences.faceColor}
                        onChange={(value) => {
                          updateColor("faceSource", "faceColor", value);
                          onFaceColorChange(value);
                        }}
                      />
                    </div>
                    <div className={styles.fabricationCard}>
                      <MockupSwitch
                        label="Return fabrication"
                        defaultChecked={preferences.returnEnabled}
                        onChange={(value) => update("returnEnabled", value)}
                      />
                      <span className={styles.fabricationCopy}>
                        <strong>Return</strong>
                        <MockupSourcePicker
                          label="Return color source"
                          name="return-source"
                          defaultValue={preferences.returnSource}
                          onChange={(value) => update("returnSource", value)}
                        />
                      </span>
                      <MockupColorPicker
                        label="Return color"
                        defaultValue={preferences.returnColor}
                        onChange={(value) =>
                          updateColor("returnSource", "returnColor", value)
                        }
                      />
                    </div>
                    <div className={styles.fabricationCard}>
                      <MockupSwitch
                        label="LED fabrication"
                        defaultChecked={preferences.ledEnabled}
                        onChange={(value) => update("ledEnabled", value)}
                      />
                      <span className={styles.fabricationCopy}>
                        <strong>LED</strong>
                        <MockupSourcePicker
                          label="LED color source"
                          name="led-source"
                          defaultValue={preferences.ledSource}
                          onChange={(value) => update("ledSource", value)}
                        />
                      </span>
                      <MockupColorPicker
                        label="LED color"
                        defaultValue={preferences.ledColor}
                        onChange={(value) =>
                          updateColor("ledSource", "ledColor", value)
                        }
                      />
                    </div>
                  </div>
                </div>}
              </div>
            ))}
          </div>
        ) : null}
        <MockupTextLinesEditor
          key={textLinesStorageKey(projectId, signId, photoVersionId)}
          storageKey={textLinesStorageKey(projectId, signId, photoVersionId)}
          signTypes={SIGN_TYPE_OPTIONS}
          disabled={busy}
          editorRef={textEditor}
        />
        {hasArtwork ? (
          <div className={styles.secondaryActions}>
            <label className={styles.uploadButton}>
              {busy ? "Uploading…" : "Upload Artwork"}
              <input
                className={styles.srOnly}
                type="file"
                accept="image/png,image/jpeg,image/svg+xml"
                disabled={busy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  if (file) void uploadArtwork(file, "replace");
                  event.currentTarget.value = "";
                }}
              />
            </label>
            <button
              type="button"
              disabled={busy}
              onClick={() => appendInput.current?.click()}
            >
              + Add another artwork
            </button>
            <input
              ref={appendInput}
              className={styles.srOnly}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml"
              disabled={busy}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void uploadArtwork(file, "append");
                event.currentTarget.value = "";
              }}
            />
          </div>
        ) : (
          <div className={styles.addArtwork}>
            <div className={styles.sectionLabel}>Artwork</div>
            <div className={styles.emptyArtwork}>
              <p>Add artwork or text to start building this sign</p>
              <div className={styles.emptyActions}>
                <label className={styles.uploadButton}>
                  Upload Artwork
                  <input
                    className={styles.srOnly}
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    disabled={busy}
                    onChange={(event) => {
                      const file = event.currentTarget.files?.[0];
                      if (file) void uploadArtwork(file, "replace");
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setLibraryPickerOpen(true)}
                >
                  From Library
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => textEditor.current?.addLine()}
                >
                  + Add Text
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      <section className={styles.nightView} aria-label="Night View">
        <span className={styles.moon} aria-hidden="true">
          ☾
        </span>
        <span className={styles.nightCopy}>
          <strong>Night View</strong>
          <span>Also generate an illuminated night version</span>
        </span>
        <button
          className={styles.switch}
          type="button"
          role="switch"
          aria-label="Generate night view"
          aria-checked={preferences.nightView}
          onClick={() => {
            update("nightView", !preferences.nightView);
            onNightViewChange(!preferences.nightView);
          }}
        >
          <i aria-hidden="true" />
        </button>
      </section>

      <div className={styles.generateActions}>
        <button
          className={styles.generateButton}
          type="button"
          onClick={onGenerate}
        >
          {busy ? "Rendering…" : "Generate Mockup"}
        </button>
      </div>
      {libraryPickerOpen ? (
        <ArtworkLibraryPickerDialog
          onClose={() => setLibraryPickerOpen(false)}
          onPick={(file) => {
            setLibraryPickerOpen(false);
            void uploadArtwork(file, "replace");
          }}
        />
      ) : null}
    </div>
  );
}
