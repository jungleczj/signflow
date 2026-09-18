"use client";

import { useRef, useState } from "react";

export type DraftMap = Readonly<{
  id: string;
  label: string;
  type: "SATELLITE" | "FLOOR_PLAN" | "INTERIOR";
  imageUrl: string | null;
}>;

export type DraftSign = Readonly<{
  id: string;
  name: string;
  color: string;
  shape: "MONUMENT" | "WALL" | "PYLON";
  border: boolean;
  pinLabel: string;
  placements: Readonly<Record<string, Readonly<{ x: number; y: number }>>>;
}>;

export function SignMapEditor({
  maps,
  signs,
  onMapsChange,
  onSignsChange,
}: Readonly<{
  maps: readonly DraftMap[];
  signs: readonly DraftSign[];
  onMapsChange: (maps: readonly DraftMap[]) => void;
  onSignsChange: (signs: readonly DraftSign[]) => void;
}>) {
  const [activeMapId, setActiveMapId] = useState(maps[0]?.id ?? "satellite");
  const [expandedSignId, setExpandedSignId] = useState<string | null>(
    signs[0]?.id ?? null,
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const activeMap = maps.find((map) => map.id === activeMapId) ?? maps[0];

  function updateSign(signId: string, patch: Partial<DraftSign>) {
    onSignsChange(signs.map((sign) => (sign.id === signId ? { ...sign, ...patch } : sign)));
  }

  function placeSign(event: React.MouseEvent<HTMLDivElement>) {
    if (!activeMap || !expandedSignId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    setPlacement(
      clamp((event.clientX - bounds.left) / bounds.width),
      clamp((event.clientY - bounds.top) / bounds.height),
    );
  }

  function setPlacement(x: number, y: number) {
    if (!activeMap || !expandedSignId) return;
    const sign = signs.find((item) => item.id === expandedSignId);
    if (!sign) return;
    updateSign(sign.id, {
      placements: { ...sign.placements, [activeMap.id]: { x, y } },
    });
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
      };
      onMapsChange([...maps, map]);
      setActiveMapId(id);
    });
    reader.readAsDataURL(file);
  }

  return (
    <section className="project-card sign-location-card" aria-labelledby="sign-location-title">
      <div className="project-card-heading">
        <div><h2 id="sign-location-title">Sign locations</h2><p>Place each Sign in every map where it appears.</p></div>
        <div className="map-actions">
          <input
            ref={fileInput}
            className="sr-only"
            type="file"
            accept="image/*"
            aria-label="Import floor plan or interior map"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) importMap(file);
              event.currentTarget.value = "";
            }}
          />
          <button className="button secondary" type="button" onClick={() => fileInput.current?.click()}>
            Add Map
          </button>
        </div>
      </div>

      <div className="map-tabs" role="tablist" aria-label="Project maps">
        {maps.map((map) => (
          <button
            key={map.id}
            type="button"
            role="tab"
            aria-selected={map.id === activeMap?.id}
            onClick={() => setActiveMapId(map.id)}
          >
            {map.label}
          </button>
        ))}
      </div>

      <div
        className={`project-map-canvas ${activeMap?.imageUrl ? "uploaded-map" : "satellite-map"}`}
        role="application"
        tabIndex={0}
        aria-label={`${activeMap?.label ?? "Project"} map. Select a Sign, then click to place it.`}
        onClick={placeSign}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setPlacement(0.5, 0.5);
          }
        }}
        style={activeMap?.imageUrl ? { backgroundImage: `url(${activeMap.imageUrl})` } : undefined}
      >
        <div className="sign-editor-overlay" onClick={(event) => event.stopPropagation()}>
          <div className="sign-editor-title">
            <span>Signs</span>
            <button
              type="button"
              aria-label="Add Sign"
              onClick={() => {
                const index = signs.length + 1;
                const id = `sign-${crypto.randomUUID()}`;
                onSignsChange([
                  ...signs,
                  {
                    id,
                    name: `Sign ${index}`,
                    color: "#E8752B",
                    shape: "WALL",
                    border: true,
                    pinLabel: String.fromCharCode(64 + Math.min(index, 26)),
                    placements: {},
                  },
                ]);
                setExpandedSignId(id);
              }}
            >
              +
            </button>
          </div>
          <div className="sign-editor-list">
            {signs.map((sign) => {
              const expanded = expandedSignId === sign.id;
              const placed = Boolean(activeMap && sign.placements[activeMap.id]);
              return (
                <div key={sign.id} className={`sign-editor-row ${expanded ? "expanded" : ""}`}>
                  <button
                    type="button"
                    className="sign-editor-summary"
                    aria-expanded={expanded}
                    onClick={() => setExpandedSignId(expanded ? null : sign.id)}
                  >
                    <span className="sign-swatch" style={{ background: sign.color }} />
                    <span><strong>{sign.name}</strong><small>{placed ? "Placed on this map" : "Click map to place"}</small></span>
                    <span aria-hidden="true">⌄</span>
                  </button>
                  {expanded ? (
                    <div className="sign-editor-fields">
                      <label>Name<input value={sign.name} onChange={(event) => updateSign(sign.id, { name: event.target.value })} /></label>
                      <div className="sign-field-grid">
                        <label>Color<input type="color" value={sign.color} onChange={(event) => updateSign(sign.id, { color: event.target.value.toUpperCase() })} /></label>
                        <label>Shape<select value={sign.shape} onChange={(event) => updateSign(sign.id, { shape: event.target.value as DraftSign["shape"] })}><option value="MONUMENT">Monument</option><option value="WALL">Wall</option><option value="PYLON">Pylon</option></select></label>
                        <label>Pin label<input maxLength={3} value={sign.pinLabel} onChange={(event) => updateSign(sign.id, { pinLabel: event.target.value.slice(0, 3) })} /></label>
                      </div>
                      <label className="checkbox-field"><input type="checkbox" checked={sign.border} onChange={(event) => updateSign(sign.id, { border: event.target.checked })} /> Show pin border</label>
                      {placed && activeMap ? (
                        <button type="button" className="text-button" onClick={() => {
                          const placements = { ...sign.placements };
                          delete placements[activeMap.id];
                          updateSign(sign.id, { placements });
                        }}>Remove from this map</button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <p className="sign-editor-help">Select a Sign, then click anywhere on the map.</p>
        </div>

        {activeMap
          ? signs.flatMap((sign) => {
              const placement = sign.placements[activeMap.id];
              return placement ? [
                <button
                  key={sign.id}
                  type="button"
                  className={`map-pin shape-${sign.shape.toLowerCase()} ${sign.border ? "with-border" : ""}`}
                  aria-label={`${sign.name} pin`}
                  style={{ left: `${placement.x * 100}%`, top: `${placement.y * 100}%`, background: sign.color }}
                  onClick={(event) => { event.stopPropagation(); setExpandedSignId(sign.id); }}
                >
                  {sign.pinLabel}
                </button>,
              ] : [];
            })
          : null}
      </div>
    </section>
  );
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, Number(value.toFixed(6))));
}
