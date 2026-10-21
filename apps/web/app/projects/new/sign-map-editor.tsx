"use client";

import { useEffect, useRef, useState } from "react";

import { ProjectGoogleMap } from "../project-google-map";
import { ProjectFieldIcon } from "../project-field-icon";
import type { ProjectMapLocation } from "../project-map-model";

export type DraftMap = Readonly<{
  id: string;
  label: string;
  type: "SATELLITE" | "FLOOR_PLAN" | "INTERIOR";
  imageUrl: string | null;
  file: File | null;
  assetHash: string | null;
}>;

export type DraftSign = Readonly<{
  id: string;
  name: string;
  color: string;
  shape: "MONUMENT" | "WALL" | "PYLON" | "DIAMOND";
  border: boolean;
  pinLabel: string;
  placements: Readonly<Record<string, Readonly<{ x: number; y: number }>>>;
}>;

export type SignPlacementCommitInput = Readonly<{
  sign: DraftSign;
  mapId: string;
  x: number;
  y: number;
}>;

export type SignPlacementCommitResult = Readonly<{
  signId?: string;
  message?: string;
}>;

type PlacementSaveStatus = Readonly<{
  key: string;
  message: string;
  failedPlacement: SignPlacementCommitInput | null;
}>;

export type SignDetailsCommitInput = Readonly<{ sign: DraftSign }>;
export type SignDetailsCommitResult = Readonly<{ message?: string }>;
export type SignDeleteCommitInput = Readonly<{ sign: DraftSign }>;
export type SignDeleteCommitResult = Readonly<{ message?: string }>;

const SIGN_COLOR_OPTIONS = [
  "#FFFFFF",
  "#000000",
  "#9CA3AF",
  "#DC2626",
  "#F97316",
  "#FACC15",
  "#22C55E",
  "#3B82F6",
] as const;

const SIGN_SHAPE_OPTIONS = [
  { value: "WALL", label: "Wall", icon: "pin" },
  { value: "MONUMENT", label: "Monument", icon: "square" },
  { value: "PYLON", label: "Pylon", icon: "circle" },
  { value: "DIAMOND", label: "Diamond", icon: "diamond" },
] as const;

export function ensureStartingSign(
  signs: readonly DraftSign[],
  mapId: string,
  createId: () => string,
): readonly DraftSign[] {
  if (signs.length > 0) return signs;
  return [
    {
      id: createId(),
      name: "Sign 1",
      color: "#DC2626",
      shape: "WALL",
      border: true,
      pinLabel: "S1",
      placements: { [mapId]: { x: 0.5, y: 0.5 } },
    },
  ];
}

export function SignMapEditor({
  maps,
  signs,
  onMapsChange,
  onSignsChange,
  satelliteLocation,
  activeMapId: controlledActiveMapId,
  onActiveMapChange,
  onPlacementCommit,
  onSignDetailsCommit,
  onSignDelete,
  usedSignIds,
  canEditSign = () => true,
  canDeleteSign = () => true,
  showHeader = true,
  showOverviewControls = false,
  onAddMapRequest,
}: Readonly<{
  maps: readonly DraftMap[];
  signs: readonly DraftSign[];
  onMapsChange?: (maps: readonly DraftMap[]) => void;
  onSignsChange: (signs: readonly DraftSign[]) => void;
  satelliteLocation: ProjectMapLocation;
  activeMapId?: string;
  onActiveMapChange?: (mapId: string) => void;
  onPlacementCommit?: (
    input: SignPlacementCommitInput,
  ) => Promise<SignPlacementCommitResult | void>;
  onSignDetailsCommit?: (
    input: SignDetailsCommitInput,
  ) => Promise<SignDetailsCommitResult | void>;
  onSignDelete?: (
    input: SignDeleteCommitInput,
  ) => Promise<SignDeleteCommitResult | void>;
  usedSignIds?: ReadonlySet<string>;
  canEditSign?: (sign: DraftSign) => boolean;
  canDeleteSign?: (sign: DraftSign) => boolean;
  showHeader?: boolean;
  showOverviewControls?: boolean;
  onAddMapRequest?: () => void;
}>) {
  const [localActiveMapId, setLocalActiveMapId] = useState(
    maps[0]?.id ?? "satellite",
  );
  const activeMapId = controlledActiveMapId ?? localActiveMapId;
  const [selectedSignId, setSelectedSignId] = useState<string | null>(
    signs[0]?.id ?? null,
  );
  const [expandedSignId, setExpandedSignId] = useState<string | null>(null);
  const [pinLabelEdit, setPinLabelEdit] = useState<{
    signId: string;
    value: string;
  } | null>(null);
  const [pinLabelConfirmed, setPinLabelConfirmed] = useState(false);
  const [placementVisible, setPlacementVisible] = useState(true);
  const [placementMessage, setPlacementMessage] = useState("");
  const [placementStatuses, setPlacementStatuses] = useState<readonly PlacementSaveStatus[]>([]);
  const [mapZoom, setMapZoom] = useState(1);
  const [mapOrigin, setMapOrigin] = useState("50% 50%");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [signPendingDeletion, setSignPendingDeletion] = useState<DraftSign | null>(null);
  const [deletingSign, setDeletingSign] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mapCanvas = useRef<HTMLDivElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteTrigger = useRef<HTMLButtonElement>(null);
  const keyboardCommitTimer = useRef<number | null>(null);
  const paletteCloseTimer = useRef<number | null>(null);
  const pinLabelConfirmedRef = useRef(false);
  const enterConfirmedSignId = useRef<string | null>(null);
  const changedSignNames = useRef(new Map<string, string>());
  const latestSignDetailsCommit = useRef(new Map<string, {
    metadataKey: string;
    promise: Promise<void>;
  }>());
  const latestPlacementAttempt = useRef(new Map<string, number>());
  const dragState = useRef<{
    signId: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
    latestX: number;
    latestY: number;
    moved: boolean;
  } | null>(null);
  const activeMap = maps.find((map) => map.id === activeMapId) ?? maps[0];

  useEffect(() => {
    if (selectedSignId && signs.some((sign) => sign.id === selectedSignId))
      return;
    setSelectedSignId(signs[0]?.id ?? null);
  }, [selectedSignId, signs]);

  useEffect(
    () => () => {
      if (keyboardCommitTimer.current !== null) {
        window.clearTimeout(keyboardCommitTimer.current);
      }
      if (paletteCloseTimer.current !== null) {
        window.clearTimeout(paletteCloseTimer.current);
      }
    },
    [],
  );

  useEffect(() => {
    const dialog = deleteDialog.current;
    if (!dialog) return;
    if (signPendingDeletion && !dialog.open) dialog.showModal();
    if (!signPendingDeletion && dialog.open) dialog.close();
  }, [signPendingDeletion]);

  function openPalette() {
    if (paletteCloseTimer.current !== null) {
      window.clearTimeout(paletteCloseTimer.current);
      paletteCloseTimer.current = null;
    }
    pinLabelConfirmedRef.current = false;
    setPinLabelConfirmed(false);
    setPaletteOpen(true);
  }

  function closePaletteSoon() {
    if (paletteCloseTimer.current !== null) {
      window.clearTimeout(paletteCloseTimer.current);
    }
    paletteCloseTimer.current = window.setTimeout(() => {
      paletteCloseTimer.current = null;
      if (pinLabelEdit && mapCanvas.current
        ?.querySelector(".sign-map-palette")
        ?.contains(document.activeElement)) return;
      if (expandedSignId && !pinLabelEdit) {
        const sign = signs.find((item) => item.id === expandedSignId);
        if (sign) void commitSignDetails(sign);
      }
      setPinLabelEdit(null);
      setExpandedSignId(null);
      setPaletteOpen(false);
    }, 120);
  }

  function selectMap(mapId: string) {
    setMapZoom(1);
    setMapOrigin("50% 50%");
    setLocalActiveMapId(mapId);
    onActiveMapChange?.(mapId);
  }

  function focusSign(sign: DraftSign) {
    setSelectedSignId(sign.id);
    const placement = activeMap ? sign.placements[activeMap.id] : null;
    if (!placement) return;
    setMapOrigin(`${placement.x * 100}% ${placement.y * 100}%`);
    setMapZoom(1.45);
  }

  function zoomMap(delta: number) {
    setMapZoom((current) =>
      Math.min(2, Math.max(1, Number((current + delta).toFixed(2)))),
    );
  }

  function recenterMap() {
    setMapZoom(1);
    setMapOrigin("50% 50%");
  }

  function updateSign(
    signId: string,
    patch: Partial<DraftSign>,
  ): DraftSign | null {
    const current = signs.find((sign) => sign.id === signId);
    if (!current) return null;
    const updated = { ...current, ...patch };
    onSignsChange(
      signs.map((sign) => (sign.id === signId ? updated : sign)),
    );
    return updated;
  }

  function commitSignDetails(sign: DraftSign): Promise<void> {
    const commit = onSignDetailsCommit;
    if (!commit) {
      changedSignNames.current.delete(sign.id);
      return Promise.resolve();
    }
    const metadataKey = JSON.stringify([
      sign.name,
      sign.color,
      sign.shape,
      sign.border,
      sign.pinLabel,
    ]);
    const latest = latestSignDetailsCommit.current.get(sign.id);
    if (latest?.metadataKey === metadataKey) return latest.promise;
    setPlacementMessage(`Saving ${sign.name}…`);
    const promise = (async () => {
      try {
        const result = await commit({ sign });
        if (changedSignNames.current.get(sign.id) === sign.name) {
          changedSignNames.current.delete(sign.id);
        }
        setPlacementMessage(result?.message ?? `${sign.name} saved.`);
      } catch (error) {
        setPlacementMessage(
          error instanceof Error
            ? `Could not save ${sign.name}. ${error.message}`
            : `Could not save ${sign.name}.`,
        );
      }
    })().finally(() => {
      if (latestSignDetailsCommit.current.get(sign.id)?.promise === promise) {
        latestSignDetailsCommit.current.delete(sign.id);
      }
    });
    latestSignDetailsCommit.current.set(sign.id, { metadataKey, promise });
    return promise;
  }

  function updateAndCommitSign(sign: DraftSign, patch: Partial<DraftSign>) {
    const updated = updateSign(sign.id, patch);
    if (updated) void commitSignDetails(updated);
  }

  function beginEditingSign(sign: DraftSign) {
    if (!canEditSign(sign)) return;
    setPinLabelEdit(null);
    setSelectedSignId(sign.id);
    setExpandedSignId(sign.id);
    openPalette();
  }

  function beginEditingPinLabel(sign: DraftSign) {
    if (!canEditSign(sign)) return;
    setPinLabelEdit({ signId: sign.id, value: sign.pinLabel });
    setSelectedSignId(sign.id);
    setExpandedSignId(sign.id);
    openPalette();
  }

  function finishEditingPinLabel(input: HTMLInputElement, confirmed: boolean) {
    const paletteItem = input.closest(".sign-map-palette-item");
    setPinLabelEdit(null);
    setExpandedSignId(null);
    pinLabelConfirmedRef.current = confirmed;
    setPinLabelConfirmed(confirmed);
    setPaletteOpen(!confirmed);
    requestAnimationFrame(() => {
      if (confirmed) mapCanvas.current?.focus({ preventScroll: true });
      else paletteItem?.querySelector<HTMLButtonElement>(".sign-map-palette-select")?.focus({ preventScroll: true });
    });
  }

  function commitPinLabel(sign: DraftSign, input: HTMLInputElement) {
    const label = pinLabelEdit?.value.trim().toUpperCase() ?? "";
    if (!label || label.length > 3) {
      input.reportValidity();
      return;
    }
    if (label !== sign.pinLabel) {
      updateAndCommitSign(sign, { pinLabel: label });
    }
    finishEditingPinLabel(input, true);
  }

  function placeSign(event: React.MouseEvent<HTMLDivElement>) {
    if (!activeMap || !selectedSignId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = clamp((event.clientX - bounds.left) / bounds.width);
    const y = clamp((event.clientY - bounds.top) / bounds.height);
    setPlacement(x, y);
    void commitPlacement(selectedSignId, x, y);
  }

  function setPlacement(x: number, y: number) {
    if (!activeMap || !selectedSignId) return;
    const sign = signs.find((item) => item.id === selectedSignId);
    if (!sign) return;
    updateSign(sign.id, {
      placements: { ...sign.placements, [activeMap.id]: { x, y } },
    });
  }

  function setSignPlacement(signId: string, x: number, y: number) {
    if (!activeMap) return;
    const sign = signs.find((item) => item.id === signId);
    if (!sign) return;
    updateSign(sign.id, {
      placements: { ...sign.placements, [activeMap.id]: { x, y } },
    });
  }

  async function commitPlacement(signId: string, x: number, y: number) {
    if (!activeMap || !onPlacementCommit) return;
    const sign = signs.find((item) => item.id === signId);
    if (!sign) return;
    await savePlacement({ sign, mapId: activeMap.id, x, y });
  }

  async function savePlacement(input: SignPlacementCommitInput) {
    if (!onPlacementCommit) return;
    const key = JSON.stringify([input.sign.id, input.mapId]);
    const attempt = (latestPlacementAttempt.current.get(key) ?? 0) + 1;
    latestPlacementAttempt.current.set(key, attempt);
    setPlacementStatuses((current) => [
      ...current.filter((status) => status.key !== key),
      { key, message: `Saving ${input.sign.name}…`, failedPlacement: null },
    ]);
    try {
      const result = await onPlacementCommit(input);
      if (attempt !== latestPlacementAttempt.current.get(key)) return;
      if (result?.signId && result.signId !== input.sign.id) {
        setSelectedSignId(result.signId);
        setExpandedSignId(null);
      }
      const statusKey = result?.signId
        ? JSON.stringify([result.signId, input.mapId])
        : key;
      setPlacementStatuses((current) => [
        ...current.filter((status) => status.key !== key && status.key !== statusKey),
        {
          key: statusKey,
          message: result?.message ??
            `${input.sign.name} saved at ${Math.round(input.x * 100)}%, ${Math.round(input.y * 100)}%.`,
          failedPlacement: null,
        },
      ]);
    } catch (error) {
      if (attempt !== latestPlacementAttempt.current.get(key)) return;
      setPlacementStatuses((current) => [
        ...current.filter((status) => status.key !== key),
        {
          key,
          message: error instanceof Error
            ? `Could not save ${input.sign.name}. Its map position is unsaved. ${error.message}`
            : `Could not save ${input.sign.name}. Its map position is unsaved.`,
          failedPlacement: input,
        },
      ]);
    }
  }

  function beginPinDrag(
    event: React.PointerEvent<HTMLButtonElement>,
    sign: DraftSign,
    placement: Readonly<{ x: number; y: number }>,
  ) {
    if (event.button !== 0) return;
    event.stopPropagation();
    setSelectedSignId(sign.id);
    dragState.current = {
      signId: sign.id,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: placement.x,
      startY: placement.y,
      latestX: placement.x,
      latestY: placement.y,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function movePin(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - drag.startClientX;
    const deltaY = event.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 4) return;
    const canvas = event.currentTarget.closest<HTMLElement>(
      ".project-map-canvas",
    );
    const bounds = canvas?.getBoundingClientRect();
    if (!bounds) return;
    drag.moved = true;
    event.preventDefault();
    event.stopPropagation();
    drag.latestX = clamp(drag.startX + deltaX / bounds.width);
    drag.latestY = clamp(drag.startY + deltaY / bounds.height);
    setSignPlacement(drag.signId, drag.latestX, drag.latestY);
  }

  function finishPinDrag(
    event: React.PointerEvent<HTMLButtonElement>,
    commit = true,
  ) {
    const drag = dragState.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (commit && drag.moved) {
      void commitPlacement(drag.signId, drag.latestX, drag.latestY);
    }
    dragState.current = null;
  }

  function movePinWithKeyboard(
    event: React.KeyboardEvent<HTMLButtonElement>,
    signId: string,
    placement: Readonly<{ x: number; y: number }>,
  ) {
    const step = event.shiftKey ? 0.05 : 0.01;
    const offset =
      event.key === "ArrowLeft"
        ? { x: -step, y: 0 }
        : event.key === "ArrowRight"
          ? { x: step, y: 0 }
          : event.key === "ArrowUp"
            ? { x: 0, y: -step }
            : event.key === "ArrowDown"
              ? { x: 0, y: step }
              : null;
    if (!offset) return;
    event.preventDefault();
    event.stopPropagation();
    setSelectedSignId(signId);
    const x = clamp(placement.x + offset.x);
    const y = clamp(placement.y + offset.y);
    setSignPlacement(signId, x, y);
    if (keyboardCommitTimer.current !== null) {
      window.clearTimeout(keyboardCommitTimer.current);
    }
    keyboardCommitTimer.current = window.setTimeout(() => {
      keyboardCommitTimer.current = null;
      void commitPlacement(signId, x, y);
    }, 160);
  }

  function importMap(file: File) {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      const id = `map-${crypto.randomUUID()}`;
      const map: DraftMap = {
        id,
        label: file.name.replace(/\.[^.]+$/, "") || "Imported map",
        type: "FLOOR_PLAN",
        imageUrl: typeof reader.result === "string" ? reader.result : null,
        file,
        assetHash: null,
      };
      onMapsChange?.([...maps, map]);
      selectMap(id);
    });
    reader.readAsDataURL(file);
  }

  function addSign() {
    const index = signs.length + 1;
    const id = `sign-${crypto.randomUUID()}`;
    onSignsChange([
      ...signs,
      {
        id,
        name: `Sign ${index}`,
        color: "#DC2626",
        shape: "WALL",
        border: true,
        pinLabel: `S${index}`,
        placements: {},
      },
    ]);
    setSelectedSignId(id);
    setExpandedSignId(id);
    openPalette();
  }

  function closeDeleteDialog() {
    if (deletingSign) return;
    deleteDialog.current?.close();
    setSignPendingDeletion(null);
    setDeleteError(null);
    requestAnimationFrame(() => deleteTrigger.current?.focus());
  }

  async function removeSign(sign: DraftSign) {
    setDeletingSign(true);
    if (onSignDelete) {
      setPlacementMessage(`Deleting ${sign.name}…`);
      try {
        const result = await onSignDelete({ sign });
        setPlacementMessage(result?.message ?? `${sign.name} deleted.`);
      } catch (error) {
        const message = error instanceof Error
          ? `Could not delete ${sign.name}. ${error.message}`
          : `Could not delete ${sign.name}.`;
        setPlacementMessage(message);
        setDeleteError(message);
        setDeletingSign(false);
        return;
      }
    }
    const nextSigns = signs.filter((item) => item.id !== sign.id);
    onSignsChange(nextSigns);
    setExpandedSignId((current) => (current === sign.id ? null : current));
    setSelectedSignId((current) =>
      current === sign.id ? (nextSigns[0]?.id ?? null) : current,
    );
    setDeletingSign(false);
    deleteDialog.current?.close();
    setSignPendingDeletion(null);
    requestAnimationFrame(() =>
      mapCanvas.current?.querySelector<HTMLButtonElement>(".sign-map-palette-new")?.focus(),
    );
  }

  return (
    <section
      className={`sign-location-card new-project-sign-locations${showHeader ? "" : " sign-location-map-only"}`}
      aria-labelledby={showHeader ? "sign-location-title" : undefined}
      aria-label={showHeader ? undefined : "Sign locations map"}
    >
      {showHeader ? (
        <header className="sign-location-header">
          <div className="sign-location-thumbnail" aria-hidden="true">
            <ProjectGoogleMap
              location={satelliteLocation}
              title={satelliteLocation.addressLine1}
            />
          </div>
          <div className="sign-location-intro">
            <div className="sign-location-title-line">
              <h2 id="sign-location-title">Sign locations</h2>
              <span>
                Starting with {signs.length}{" "}
                {signs.length === 1 ? "sign" : "signs"}
              </span>
            </div>
            <p>
              We started one sign near the address. You can adjust sign
              locations later.
            </p>
          </div>
          <button
            className="button secondary sign-location-toggle"
            type="button"
            aria-expanded={placementVisible}
            onClick={() => setPlacementVisible((visible) => !visible)}
          >
            {placementVisible ? "Hide placement" : "Show placement"}
          </button>
        </header>
      ) : null}

      {placementVisible ? (
        <div className="sign-location-placement">
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label="Import floor plan or interior map"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) importMap(file);
              event.currentTarget.value = "";
            }}
          />
          <div
            className={
              showOverviewControls ? "overview-map-toolbar" : "sign-map-toolbar"
            }
          >
            <div
              className={
                showOverviewControls ? "overview-map-tabs" : "map-tabs"
              }
              role="tablist"
              aria-label="Project maps"
            >
              {maps.map((map) => (
                <button
                  key={map.id}
                  type="button"
                  role="tab"
                  aria-selected={map.id === activeMap?.id}
                  onClick={() => selectMap(map.id)}
                >
                  {map.label}
                </button>
              ))}
            </div>
            {onMapsChange || onAddMapRequest ? (
              <div className="map-create-menu">
                <button
                  type="button"
                  aria-label="Add map or Sign"
                  aria-haspopup="menu"
                  onClick={() =>
                    onMapsChange
                      ? fileInput.current?.click()
                      : onAddMapRequest?.()
                  }
                >
                  <ProjectFieldIcon name="plus" /> <span>Add Map</span>
                </button>
                <div className="map-create-menu-panel" role="menu">
                  <button type="button" role="menuitem" onClick={addSign}>
                    <ProjectFieldIcon name="plus" />
                    <span>Add Sign</span>
                  </button>
                </div>
              </div>
            ) : null}
            <button
              className="overview-map-fullscreen"
              type="button"
              aria-label="View map fullscreen"
              onClick={() => void mapCanvas.current?.requestFullscreen?.()}
            >
              <MapControlIcon name="expand" />
            </button>
          </div>

          <div
            ref={mapCanvas}
            className={`project-map-canvas${showOverviewControls ? " overview-map" : ""} ${activeMap?.imageUrl ? "uploaded-map" : "google-project-map"}`}
            role="application"
            tabIndex={0}
            aria-label={`${activeMap?.label ?? "Project"} map. Select a Sign, then click to place it.`}
            onClick={placeSign}
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setPlacement(0.5, 0.5);
                if (selectedSignId) {
                  void commitPlacement(selectedSignId, 0.5, 0.5);
                }
              }
            }}
          >
            <div
              className={
                showOverviewControls ? "overview-map-viewport" : "sign-map-base"
              }
              style={{
                ...(activeMap?.imageUrl
                  ? { backgroundImage: `url(${activeMap.imageUrl})` }
                  : {}),
                transform: `scale(${mapZoom})`,
                transformOrigin: mapOrigin,
              }}
            >
              {activeMap?.type === "SATELLITE" ? (
                <ProjectGoogleMap
                  location={satelliteLocation}
                  title={satelliteLocation.addressLine1}
                />
              ) : null}
            </div>

            <div
              className="sign-map-palette"
              data-open={paletteOpen ? "true" : "false"}
              data-editing={expandedSignId ? "true" : "false"}
              data-pin-label-confirmed={pinLabelConfirmed ? "true" : "false"}
              aria-label="Sign location controls"
              onMouseEnter={() => {
                if (!pinLabelConfirmedRef.current) openPalette();
              }}
              onMouseLeave={() => {
                pinLabelConfirmedRef.current = false;
                setPinLabelConfirmed(false);
                closePaletteSoon();
              }}
              onFocus={openPalette}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  closePaletteSoon();
                }
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  if (expandedSignId) {
                    const sign = signs.find(
                      (item) => item.id === expandedSignId,
                    );
                    if (sign) void commitSignDetails(sign);
                    setExpandedSignId(null);
                    setPaletteOpen(true);
                  } else {
                    setPaletteOpen(false);
                  }
                  event.currentTarget
                    .querySelector<HTMLButtonElement>("button")
                    ?.focus();
                }
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="sign-map-palette-collapsed">
                <div className="sign-map-palette-expanded">
                  {signs.map((sign) => {
                    const selected = selectedSignId === sign.id;
                    const placed = Boolean(
                      activeMap && sign.placements[activeMap.id],
                    );
                    const editing = expandedSignId === sign.id;
                    const editingPinLabel = pinLabelEdit?.signId === sign.id;
                    return (
                      <div
                        className={`sign-map-palette-item${editing ? " editing" : ""}`}
                        data-editing-label={editingPinLabel ? "true" : undefined}
                        key={sign.id}
                      >
                        <div
                          className={`sign-map-palette-row${selected ? " selected" : ""}`}
                        >
                          {editingPinLabel ? (
                            <div className="sign-map-palette-pin">
                              <input
                                className="sign-map-pin-label-editor"
                                autoFocus
                                aria-label={`Pin label for ${sign.name}`}
                                autoCapitalize="characters"
                                autoComplete="off"
                                maxLength={3}
                                pattern={".*\\S.*"}
                                required
                                spellCheck={false}
                                value={pinLabelEdit.value}
                                onFocus={(event) => event.currentTarget.select()}
                                onChange={(event) => setPinLabelEdit({
                                  signId: sign.id,
                                  value: event.currentTarget.value,
                                })}
                                onKeyDown={(event) => {
                                  if (event.key === "Enter") {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    commitPinLabel(sign, event.currentTarget);
                                  } else if (event.key === "Escape") {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    finishEditingPinLabel(event.currentTarget, false);
                                  }
                                }}
                              />
                            </div>
                          ) : (
                          <button
                            className="sign-map-palette-select"
                            type="button"
                            aria-label={`Focus ${sign.name}`}
                            aria-pressed={selected}
                            aria-keyshortcuts={canEditSign(sign) ? "F2" : undefined}
                            title={`${sign.name} · ${placed ? "Placed" : "Choose a position"}. Double click the pin label or press F2 to edit it.`}
                            onClick={() => focusSign(sign)}
                            onDoubleClick={() => beginEditingSign(sign)}
                            onKeyDown={(event) => {
                              if (event.key !== "F2") return;
                              event.preventDefault();
                              event.stopPropagation();
                              beginEditingPinLabel(sign);
                            }}
                          >
                            <span
                              className="sign-map-palette-pin"
                              onDoubleClick={(event) => {
                                event.stopPropagation();
                                beginEditingPinLabel(sign);
                              }}
                            >
                              {selected ? (
                                <SignPinIcon
                                  color={sign.color}
                                  label={sign.pinLabel}
                                  shape={sign.shape}
                                  border={sign.border}
                                />
                              ) : (
                                <span>{sign.pinLabel}</span>
                              )}
                            </span>
                            <span className="sign-map-palette-name">
                              {sign.name}
                            </span>
                          </button>
                          )}
                          {canEditSign(sign) ? (
                            <button
                              className="sign-map-palette-action"
                              type="button"
                              aria-label={`Edit ${sign.name}`}
                              aria-expanded={editing}
                              onClick={() => {
                                if (editing) {
                                  void commitSignDetails(sign);
                                  setExpandedSignId(null);
                                } else {
                                  beginEditingSign(sign);
                                }
                              }}
                            >
                              <PaletteActionIcon name="edit" />
                            </button>
                          ) : null}
                          {canDeleteSign(sign) ? (
                            <button
                              className="sign-map-palette-action danger"
                              type="button"
                              aria-label={`Delete ${sign.name}`}
                              onClick={(event) => {
                                deleteTrigger.current = event.currentTarget;
                                setDeleteError(null);
                                setSignPendingDeletion(sign);
                              }}
                            >
                              <PaletteActionIcon name="delete" />
                            </button>
                          ) : null}
                        </div>
                        {editing && canEditSign(sign) ? (
                          <div
                            className="sign-map-inline-editor"
                            role="group"
                            aria-label={`Edit ${sign.name}`}
                          >
                            <input
                              autoFocus={!editingPinLabel}
                              aria-label={`Sign name for ${sign.name}`}
                              value={sign.name}
                              onChange={(event) => {
                                changedSignNames.current.set(sign.id, event.target.value);
                                updateSign(sign.id, {
                                  name: event.target.value,
                                });
                              }}
                              onBlur={(event) => {
                                if (enterConfirmedSignId.current === sign.id) {
                                  enterConfirmedSignId.current = null;
                                  return;
                                }
                                const name = event.currentTarget.value.trim();
                                if (!name) return;
                                if (!changedSignNames.current.has(sign.id)) return;
                                changedSignNames.current.set(sign.id, name);
                                const updated = updateSign(sign.id, { name });
                                if (updated) void commitSignDetails(updated);
                              }}
                              onKeyDown={(event) => {
                                if (event.key !== "Enter") return;
                                event.preventDefault();
                                event.stopPropagation();
                                const name = event.currentTarget.value.trim();
                                if (!name) return;
                                if (changedSignNames.current.has(sign.id)) {
                                  changedSignNames.current.set(sign.id, name);
                                  const updated = updateSign(sign.id, { name });
                                  if (updated) void commitSignDetails(updated);
                                }
                                enterConfirmedSignId.current = sign.id;
                                setExpandedSignId(null);
                                setPaletteOpen(true);
                              }}
                            />
                            <div
                              className="sign-map-color-options"
                              aria-label="Sign color"
                            >
                              {SIGN_COLOR_OPTIONS.map((color) => (
                                <button
                                  key={color}
                                  type="button"
                                  aria-label={`Use ${color} for ${sign.name}`}
                                  aria-pressed={sign.color === color}
                                  style={{ backgroundColor: color }}
                                  onClick={() =>
                                    updateAndCommitSign(sign, { color })
                                  }
                                >
                                  {sign.color === color ? "✓" : ""}
                                </button>
                              ))}
                            </div>
                            <div className="sign-map-shape-options">
                              {SIGN_SHAPE_OPTIONS.map((option) => (
                                <button
                                  key={option.value}
                                  type="button"
                                  aria-label={`${option.label} shape for ${sign.name}`}
                                  aria-pressed={sign.shape === option.value}
                                  onClick={() =>
                                    updateAndCommitSign(sign, {
                                      shape: option.value,
                                    })
                                  }
                                >
                                  <SignShapeIcon name={option.icon} />
                                </button>
                              ))}
                              <button
                                className="sign-map-border-option"
                                type="button"
                                role="switch"
                                aria-label={`${sign.border ? "Hide" : "Show"} outline for ${sign.name}`}
                                aria-checked={sign.border}
                                onClick={() =>
                                  updateAndCommitSign(sign, {
                                    border: !sign.border,
                                  })
                                }
                              >
                                <span />
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                  <button
                    className="sign-map-palette-new"
                    type="button"
                    aria-label="Add Sign"
                    onClick={addSign}
                  >
                    <ProjectFieldIcon name="plus" />
                    <span>New Sign</span>
                  </button>
                </div>
              </div>
            </div>

            <div
              className="overview-map-navigation"
              aria-label="Map navigation controls"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="overview-map-zoom-control">
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={mapZoom >= 2}
                  onClick={() => zoomMap(0.25)}
                >
                  +
                </button>
                <span aria-hidden="true" />
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={mapZoom <= 1}
                  onClick={() => zoomMap(-0.25)}
                >
                  −
                </button>
              </div>
              <button
                className="overview-map-recenter"
                type="button"
                aria-label="Recenter map"
                onClick={recenterMap}
              >
                <MapControlIcon name="compass" />
              </button>
            </div>

            {activeMap
              ? signs.flatMap((sign) => {
                  const placement = sign.placements[activeMap.id];
                  return placement
                    ? [
                        <button
                          key={sign.id}
                          type="button"
                          className={`map-pin sign-map-pin${selectedSignId === sign.id ? " selected" : ""}`}
                          aria-label={`${sign.name} pin`}
                          style={{
                            left: `${placement.x * 100}%`,
                            top: `${placement.y * 100}%`,
                          }}
                          aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Shift+ArrowUp Shift+ArrowDown Shift+ArrowLeft Shift+ArrowRight"
                          onPointerDown={(event) =>
                            beginPinDrag(event, sign, placement)
                          }
                          onPointerMove={movePin}
                          onPointerUp={finishPinDrag}
                          onPointerCancel={(event) =>
                            finishPinDrag(event, false)
                          }
                          onKeyDown={(event) =>
                            movePinWithKeyboard(event, sign.id, placement)
                          }
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedSignId(sign.id);
                          }}
                        >
                          <SignPinIcon
                            className="sign-map-pin-marker"
                            color={sign.color}
                            label={sign.pinLabel}
                            shape={sign.shape}
                            border={sign.border}
                          />
                        </button>,
                      ]
                    : [];
                })
              : null}
          </div>
          {placementMessage ? <p className="sign-location-save-status" role="status">{placementMessage}</p> : null}
          {placementStatuses.map((status) => (
            <p className="sign-location-save-status" role="status" key={status.key}>
              {status.message}
              {status.failedPlacement ? (
                <button type="button" aria-label={`Retry saving ${status.failedPlacement.sign.name} position`} onClick={() => {
                  if (status.failedPlacement) void savePlacement(status.failedPlacement);
                }}>
                  Retry save
                </button>
              ) : null}
            </p>
          ))}
        </div>
      ) : null}
      <dialog
        ref={deleteDialog}
        className="sign-delete-dialog"
        aria-labelledby="sign-delete-dialog-title"
        onCancel={(event) => {
          event.preventDefault();
          closeDeleteDialog();
        }}
      >
        <h2 id="sign-delete-dialog-title">
          Delete {signPendingDeletion?.name ?? "Sign"}?
        </h2>
        {signPendingDeletion && usedSignIds?.has(signPendingDeletion.id) ? (
          <p>This Sign is already in use. Deleting it permanently removes the Sign and its map positions from this project. Its related survey photos, measurements, and mockups will no longer appear in Edit Survey or active project views. This action cannot be undone. Are you sure you want to delete it?</p>
        ) : (
          <p>This removes the Sign and its map positions. Any related survey or mockup evidence will no longer appear in active project views. This action cannot be undone.</p>
        )}
        {deleteError ? <p className="sign-delete-dialog-error" role="alert">{deleteError}</p> : null}
        <div className="sign-delete-dialog-actions">
          <button className="button secondary" type="button" disabled={deletingSign} onClick={closeDeleteDialog}>Cancel</button>
          <button className="button danger" type="button" disabled={deletingSign} onClick={() => {
            if (signPendingDeletion) void removeSign(signPendingDeletion);
          }}>{deletingSign ? "Deleting…" : "Delete Sign"}</button>
        </div>
      </dialog>
    </section>
  );
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, Number(value.toFixed(6))));
}

function signPinLabelColor(color: string): string {
  return color.toUpperCase() === "#FFFFFF" ? "#171717" : "#FFFFFF";
}

export function SignPinIcon({
  className = "",
  color,
  label,
  shape,
  border,
}: Readonly<{
  className?: string;
  color: string;
  label: string;
  shape: DraftSign["shape"];
  border: boolean;
}>) {
  return (
    <span
      className={`sign-pin-icon${className ? ` ${className}` : ""}`}
      data-shape={shape.toLocaleLowerCase("en-US")}
      data-border={border ? "true" : "false"}
      style={{ color }}
      aria-hidden="true"
    >
      {shape === "WALL" ? <i className="sign-pin-waterdrop" /> : (
      <svg viewBox="0 0 44 44" focusable="false">
        {shape === "MONUMENT" ? (
          <rect
            x="3"
            y="3"
            width="38"
            height="38"
            rx="7"
            fill="currentColor"
            stroke={border ? "white" : "none"}
            strokeWidth={border ? 2.2 : 0}
          />
        ) : shape === "PYLON" ? (
          <circle
            cx="22"
            cy="22"
            r="19"
            fill="currentColor"
            stroke={border ? "white" : "none"}
            strokeWidth={border ? 2.2 : 0}
          />
        ) : (
          <path
            d="M22 2 42 22 22 42 2 22 22 2Z"
            fill="currentColor"
            stroke={border ? "white" : "none"}
            strokeWidth={border ? 2.2 : 0}
            strokeLinejoin="round"
          />
        )}
      </svg>
      )}
      <span style={{ color: signPinLabelColor(color) }}>{label}</span>
    </span>
  );
}

function SignShapeIcon({
  name,
}: Readonly<{ name: "pin" | "square" | "circle" | "diamond" }>) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      {name === "pin" ? (
        <>
          <path d="M12 21s6-5.1 6-11a6 6 0 1 0-12 0c0 5.9 6 11 6 11Z" />
          <circle cx="12" cy="10" r="2" />
        </>
      ) : name === "square" ? (
        <rect x="5" y="5" width="14" height="14" rx="1.5" />
      ) : name === "circle" ? (
        <circle cx="12" cy="12" r="7" />
      ) : (
        <path d="m12 4 8 8-8 8-8-8 8-8Z" />
      )}
    </svg>
  );
}

function PaletteActionIcon({ name }: Readonly<{ name: "edit" | "delete" }>) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      {name === "edit" ? (
        <>
          <path d="m4 20 4.4-1 10.8-10.8a2.1 2.1 0 0 0-3-3L5.4 16 4 20Z" />
          <path d="m14.7 6.7 2.6 2.6" />
        </>
      ) : (
        <>
          <path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13" />
          <path d="M10 11v5M14 11v5" />
        </>
      )}
    </svg>
  );
}

function MapControlIcon({ name }: Readonly<{ name: "expand" | "compass" }>) {
  const path =
    name === "expand" ? (
      <>
        <path d="M8 3H3v5M16 3h5v5M21 16v5h-5M3 16v5h5" />
        <path d="m3 8 6-6M21 8l-6-6M21 16l-6 6M3 16l6 6" />
      </>
    ) : (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2.1 4.9-4.9 2.1 2.1-4.9 4.9-2.1Z" />
      </>
    );
  return (
    <svg
      aria-hidden="true"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.75"
    >
      {path}
    </svg>
  );
}
