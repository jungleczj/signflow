"use client";

import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
  type ReactNode,
} from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
import type { CabinetLayer } from "./cabinet-drawing";
import type { MockupCompositionPreferences } from "../../mockup-composition-preferences";
import {
  isFlatSign,
  supportsFilm,
  validFilm,
  validSupport,
  channelSupport,
  type MockupFilm,
} from "@signflow/vertical-signage/mockup-text-composition";
import {
  TEXT_DISPLAY_FONT_FAMILIES,
  TEXT_FONT_FAMILIES,
  TEXT_FONT_WEIGHTS,
  type TextLine,
} from "../../mockup-text-lines-model";
import styles from "./sign-toolbar.module.css";

const cabinetType = "Cabinet/Lightbox Sign";
const replacement = "Face replacement";
export { isFlatSign };
type AnchorProps = {
  id: string;
  index: number;
  thumbnail: string;
  locked: boolean;
  select: (id: string) => void;
  lock: (value: boolean) => void;
};
type Target = (AnchorProps & { node: HTMLDivElement }) | null;
const Host = createContext<Target>(null);
const Bind = createContext<Dispatch<SetStateAction<Target>> | null>(null);
const Layers = createContext<ReadonlyMap<string, CabinetLayer>>(new Map());
const Expand = createContext<() => void>(() => {});
export const NightRequest = createContext<{
  current: (() => void) | null;
} | null>(null);

export function SignEditing({
  children,
  layers,
  expand,
}: {
  children: ReactNode;
  layers: ReadonlyMap<string, CabinetLayer>;
  expand: () => void;
}) {
  const [target, bind] = useState<Target>(null);
  const night = useRef<(() => void) | null>(null);
  return (
    <Bind.Provider value={bind}>
      <Host.Provider value={target}>
        <Layers.Provider value={layers}>
          <Expand.Provider value={expand}>
            <NightRequest.Provider value={night}>
              {children}
            </NightRequest.Provider>
          </Expand.Provider>
        </Layers.Provider>
      </Host.Provider>
    </Bind.Provider>
  );
}

// The selected photo frame owns the anchor. The Composition card owns the data.
export function SignToolbarAnchor({
  id,
  index,
  thumbnail,
  visible,
  locked,
  lock,
  select,
}: AnchorProps & { visible: boolean }) {
  const bind = useContext(Bind);
  const root = useRef<HTMLDivElement>(null);
  const selectRef = useRef(select);
  selectRef.current = select;
  useLayoutEffect(() => {
    const node = root.current;
    if (!bind || !node) return;
    bind({
      node,
      id,
      index,
      thumbnail,
      locked,
      lock,
      select: (next) => selectRef.current(next),
    });
    return () => bind((t) => (t?.node === node ? null : t));
  }, [bind, id, index, thumbnail, locked, lock]);
  useLayoutEffect(() => {
    const node = root.current;
    const frame = node?.closest("[data-resize-scene]");
    const box = node?.parentElement;
    if (!node || !frame || !box) return;
    function place() {
      if (!node || !frame || !box) return;
      const photo = frame.getBoundingClientRect();
      const container = box.getBoundingClientRect();
      // Transparent source padding is outside the handles. Keep the toolbar
      // next to the visible selection, allowing for a wider film or support.
      const bounds =
        box
          .querySelector("[data-visible-artwork-bounds]")
          ?.getBoundingClientRect() ?? container;
      const extra = box
        .querySelector("[data-film],[data-channel-support]")
        ?.getBoundingClientRect();
      const top = Math.min(bounds.top, extra?.top ?? bounds.top);
      const bottom = Math.max(bounds.bottom, extra?.bottom ?? bounds.bottom);
      const available = Math.max(0, photo.width - 16);
      node.style.maxWidth = available + "px";
      const width = Math.min(available, node.offsetWidth);
      const center = Math.min(
        photo.right - width / 2 - 8,
        Math.max(photo.left + width / 2 + 8, bounds.left + bounds.width / 2),
      );
      node.style.left = center - container.left - box.clientLeft + "px";
      const gap = photo.width < 460 ? 12 : 24;
      const above =
        photo.bottom - bottom < node.offsetHeight + gap + 6 &&
        top - photo.top > node.offsetHeight + 30;
      const desired = above ? top - node.offsetHeight - 30 : bottom + gap;
      const y = Math.max(
        photo.top + 6,
        Math.min(photo.bottom - node.offsetHeight - 6, desired),
      );
      node.style.top = y - container.top - box.clientTop + "px";
      node.dataset.above = String(above);
      const row = node.getBoundingClientRect();
      const roomTop = row.top - photo.top - 12;
      const roomBottom = photo.bottom - row.bottom - 12;
      // Keep a two-row menu outside the selected artwork when it fits.
      const menuAbove = above
        ? roomTop >= 78 || roomTop > roomBottom
        : roomBottom < 78 && roomTop > roomBottom;
      node.dataset.menuAbove = String(menuAbove);
      node.style.setProperty(
        "--popup-height",
        Math.max(40, menuAbove ? roomTop : roomBottom) + "px",
      );
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(frame);
    observer.observe(node);
    observer.observe(box);
    return () => observer.disconnect();
  });
  return (
    <div
      ref={root}
      hidden={!visible}
      className={styles.anchor}
      data-sign-toolbar-anchor=""
    />
  );
}

type Change = Partial<
  Pick<
    MockupCompositionPreferences,
    | "signType"
    | "support"
    | "film"
    | "material"
    | "lighting"
    | "mount"
    | "faceColor"
    | "returnColor"
  >
>;
type Props = {
  id: string;
  values: MockupCompositionPreferences | TextLine;
  options: readonly string[];
  update: (change: Change) => void;
  disabled: boolean;
  text?: (patch: Partial<TextLine>) => void;
};

const clean = (type: string) => type.replace(" (Beta)", "");
const ink = (color: string) =>
  color.toLowerCase() === "#ffffff" ? "#fff" : color.toLowerCase();
const paths = {
  type: "M3 4h18v16H3z M8 16l4-9 4 9 M9 13h6",
  light: "M4 4v16 M4 8h5v8H4 M13 12h6 M13 8l4-3 M13 16l4 3",
  settings: "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h2m4 0h12M8 4v4m7 2v4m-8 2v4",
  mount: "M3 6h18v12H3z M3 12h18 M7 9v6m10-6v6",
  menu: "M5 12h.1m6.9 0h.1m6.9 0h.1",
  chevron: "M6 9l6 6 6-6",
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "menu" ? 4 : 1.7}
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
function Picker({
  name,
  icon,
  value,
  choices,
  change,
}: {
  name: string;
  icon: keyof typeof paths;
  value: string;
  choices: readonly (string | readonly [string, string])[];
  change: (value: string) => void;
}) {
  const items = choices.map((choice) =>
    typeof choice === "string" ? ([choice, clean(choice)] as const) : choice,
  );
  return (
    <label className={styles.pill} title={name}>
      <Icon name={icon} />
      <span>{items.find(([id]) => id === value)?.[1] ?? name}</span>
      <select
        aria-label={name}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {!value && (
          <option value="" disabled>
            {name}
          </option>
        )}
        {items.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
function Color({
  name,
  value,
  change,
}: {
  name: string;
  value: string;
  change: (value: string) => void;
}) {
  return (
    <label className={styles.pill} title={name}>
      <i style={{ backgroundColor: value }} />
      {ink(value)}
      <input
        type="color"
        aria-label={name}
        value={value}
        onChange={(e) => change(e.target.value.toUpperCase())}
      />
    </label>
  );
}

function Coverage({
  name,
  value,
  change,
}: {
  name: string;
  value: { width: number; height: number; color: string };
  change: (
    patch: Partial<{ width: number; height: number; color: string }>,
  ) => void;
}) {
  return (
    <>
      <Color
        name={name + " color"}
        value={value.color}
        change={(color) => change({ color })}
      />
      {(["width", "height"] as const).map((axis) => (
        <label className={styles.number} key={axis}>
          {axis === "width" ? "W" : "H"}
          <input
            type="number"
            aria-label={name + " " + axis}
            min={10}
            max={400}
            step={1}
            defaultValue={value[axis]}
            onChange={(e) => {
              if (e.target.validity.valid && e.target.value)
                change({ [axis]: e.target.valueAsNumber });
            }}
            onBlur={(e) => {
              e.target.value = String(value[axis]);
            }}
          />
          %
        </label>
      ))}
    </>
  );
}

export function SignToolbar({
  id,
  values,
  options,
  update,
  disabled,
  text,
}: Props) {
  const host = useContext(Host);
  const expand = useContext(Expand);
  const layer = useContext(Layers).get(id);
  const night = useContext(NightRequest);
  const marker = useRef<HTMLSpanElement>(null);
  const pending = useRef<boolean | null>(null);
  const [menu, setMenu] = useState("");
  const type = values.signType ?? "";
  const cabinet = type === cabinetType ? layer : undefined;
  const box = cabinet?.value;
  const replacing = box?.mode === "face-replacement";
  const flat = isFlatSign(type);
  const face = cabinet?.target === "face";
  const film = supportsFilm(type);
  const support = validSupport(values.support, type, values.mount)
    ? values.support
    : channelSupport(type, values.mount);
  const mountName = values.mount === "Raceway Mount" ? "Raceway" : "Backer";
  const sheet = validFilm(values.film, type) ? values.film : undefined;
  const number = (host?.index ?? 0) + 1;
  const label = face
    ? text
      ? "Text"
      : "Artwork"
    : replacing
      ? "Cabinet face"
      : box
        ? "Cabinet"
        : text
          ? "Text"
          : "Artwork";
  useLayoutEffect(() => {
    if (cabinet && pending.current !== null) {
      const request = pending.current;
      pending.current = null;
      cabinet.replaceFace(request);
    }
  }, [cabinet]);
  useLayoutEffect(() => setMenu(""), [host?.id, type, values.mount, replacing]);
  function choose(choice: string) {
    setMenu("");
    if (choice === replacement || choice === cabinetType) {
      const faceOnly = choice === replacement;
      if (faceOnly) night?.current?.();
      if (cabinet) cabinet.replaceFace(faceOnly);
      else {
        pending.current = faceOnly;
        update({
          signType: cabinetType,
          ...(text && !type && values.faceColor === "#F4F0E6"
            ? { faceColor: "#18232B" }
            : {}),
        });
      }
    } else {
      pending.current = null;
      update({
        signType: choice,
        ...(isFlatSign(choice)
          ? { lighting: "Non-illuminated", mount: "Flush Mount" }
          : {}),
      });
    }
  }
  function configure() {
    expand();
    setMenu("");
    requestAnimationFrame(() => {
      const card = marker.current?.closest("article");
      card?.scrollIntoView({ block: "center" });
      card
        ?.querySelector<HTMLElement>(
          box
            ? 'input[aria-label="Cabinet width"]'
            : text
              ? 'input[type="text"]'
              : "button[aria-haspopup]",
        )
        ?.focus({ preventScroll: true });
    });
  }
  function setFilm(change: Partial<MockupFilm>) {
    update({
      film: {
        material: "opaque",
        color: "#FFFFFF",
        width: 100,
        height: 100,
        ...sheet,
        ...change,
      },
    });
  }
  function toggle(name: string) {
    setMenu((old) => (old === name ? "" : name));
  }
  return (
    <>
      <span ref={marker} hidden />
      {host?.id === id &&
        !disabled &&
        createPortal(
          <div
            role="toolbar"
            aria-label="Sign editing"
            className={styles.toolbar}
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") {
                setMenu("");
                host.node.parentElement?.focus({ preventScroll: true });
              }
            }}
          >
            <div className={styles.row}>
              <button
                type="button"
                aria-label="Selected layer"
                aria-expanded={menu === "layer"}
                onClick={() => toggle("layer")}
              >
                <Image
                  className={styles.layerIcon}
                  alt=""
                  src={host.thumbnail}
                  width={20}
                  height={20}
                  draggable={false}
                  unoptimized
                />
                {label} {number}
                <Icon name="chevron" />
              </button>
              <Picker
                name="Sign type"
                icon="type"
                value={replacing ? replacement : type}
                choices={options.flatMap((name) =>
                  name === cabinetType ? [name, replacement] : [name],
                )}
                change={choose}
              />
              {box && cabinet ? (
                face ? (
                  <>
                    <button type="button" onClick={() => toggle("face")}>
                      Scale {box.artScale}%
                    </button>
                    {text && (
                      <Color
                        name="Text color"
                        value={values.faceColor}
                        change={(faceColor) => update({ faceColor })}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <Picker
                      name="Lighting"
                      icon="light"
                      value={box.light}
                      choices={[
                        ["internal", "Internal LED"],
                        ["off", "Off"],
                      ]}
                      change={(light) =>
                        cabinet.edit?.({
                          light: light === "internal" ? "internal" : "off",
                        })
                      }
                    />
                    {!replacing && (
                      <Picker
                        name="Mount"
                        icon="mount"
                        value={box.mount}
                        choices={[
                          ["flush", "Flush"],
                          ["raceway", "Raceway"],
                          ["backer", "Backer"],
                        ]}
                        change={(mount) =>
                          cabinet.edit?.({
                            mount:
                              mount === "backer"
                                ? "backer"
                                : mount === "raceway"
                                  ? "raceway"
                                  : "flush",
                          })
                        }
                      />
                    )}
                    <Color
                      name="Face color"
                      value={box.faceColor ?? "#ffffff"}
                      change={(faceColor) => cabinet.edit?.({ faceColor })}
                    />
                  </>
                )
              ) : (
                type && (
                  <>
                    {!flat && (
                      <Picker
                        name="Lighting"
                        icon="light"
                        value={values.lighting}
                        choices={[
                          "Front-lit",
                          "Halo",
                          "Combination",
                          "Non-illuminated",
                        ]}
                        change={(lighting) => update({ lighting })}
                      />
                    )}
                    {!flat &&
                      !["Pylon Sign (Beta)", "Monument Sign (Beta)"].includes(
                        type,
                      ) && (
                        <Picker
                          name="Mount"
                          icon="mount"
                          value={values.mount}
                          choices={[
                            "Flush Mount",
                            "Raceway Mount",
                            "Backer Mount",
                          ]}
                          change={(mount) => update({ mount })}
                        />
                      )}
                    {support && (
                      <button
                        type="button"
                        aria-label={mountName + " dimensions"}
                        aria-expanded={menu === "support"}
                        onClick={() => toggle("support")}
                      >
                        {support.width}% × {support.height}%
                      </button>
                    )}
                    {film ? (
                      <button
                        type="button"
                        aria-expanded={menu === "film"}
                        onClick={() => toggle("film")}
                      >
                        Film
                      </button>
                    ) : (
                      !flat && (
                        <Picker
                          name="Material"
                          icon="mount"
                          value={values.material}
                          choices={["Acrylic", "Aluminum", "Polycarbonate"]}
                          change={(material) => update({ material })}
                        />
                      )
                    )}
                    <Color
                      name={text ? "Text color" : "Face color"}
                      value={values.faceColor}
                      change={(faceColor) => update({ faceColor })}
                    />
                  </>
                )
              )}
              <button
                type="button"
                aria-expanded={menu === "configure" || menu === "styling"}
                onClick={() => toggle("configure")}
              >
                <Icon name="settings" />
                Configure
              </button>
              <button
                type="button"
                aria-label="More actions"
                aria-expanded={menu === "more"}
                onClick={() => toggle("more")}
              >
                <Icon name="menu" />
              </button>
            </div>
            {menu && (
              <div className={styles.popover}>
                {menu === "layer" && (
                  <select
                    aria-label="Select layer"
                    value={id}
                    onChange={(event) => {
                      const next = Array.from(
                        host.node
                          .closest("[data-resize-scene]")
                          ?.querySelectorAll<HTMLElement>(
                            "[data-artwork-id]",
                          ) ?? [],
                      ).find((n) => n.dataset.artworkId === event.target.value);
                      if (next) {
                        next.focus({ preventScroll: true });
                        host.select(event.target.value);
                        setMenu("");
                      }
                    }}
                  >
                    {Array.from(
                      host.node
                        .closest("[data-resize-scene]")
                        ?.querySelectorAll<HTMLElement>("[data-artwork-id]") ??
                        [],
                    ).map((n, i) => (
                      <option
                        key={n.dataset.artworkId}
                        value={n.dataset.artworkId}
                      >
                        {n.dataset.artworkId?.startsWith("text-line:")
                          ? "Text"
                          : "Artwork"}{" "}
                        {i + 1}
                      </option>
                    ))}
                  </select>
                )}
                {menu === "film" && film && (
                  <>
                    <select
                      aria-label="Film material"
                      value={sheet?.material ?? ""}
                      onChange={(e) => {
                        const material = e.target.value;
                        if (
                          material === "opaque" ||
                          material === "perforated" ||
                          material === "frosted"
                        )
                          setFilm({ material });
                        else update({ film: undefined });
                      }}
                    >
                      <option value="">No film</option>
                      <option value="opaque">Opaque vinyl</option>
                      <option value="perforated">Perforated</option>
                      <option value="frosted">Frosted</option>
                    </select>
                    {sheet && (
                      <Coverage name="Film" value={sheet} change={setFilm} />
                    )}
                  </>
                )}
                {menu === "support" && support && (
                  <Coverage
                    name={mountName}
                    value={support}
                    change={(patch) =>
                      update({ support: { ...support, ...patch } })
                    }
                  />
                )}
                {menu === "configure" && (
                  <>
                    {text && (
                      <button type="button" onClick={() => setMenu("styling")}>
                        Styling
                      </button>
                    )}
                    {cabinet && box && !face && (
                      <>
                        <Picker
                          name="Face material"
                          icon="type"
                          value={box.material}
                          choices={["Acrylic", "Polycarbonate"]}
                          change={(material) =>
                            cabinet.edit?.({
                              material:
                                material === "Acrylic"
                                  ? "Acrylic"
                                  : "Polycarbonate",
                            })
                          }
                        />
                        {!replacing && (
                          <>
                            <Color
                              name="Body color"
                              value={box.bodyColor}
                              change={(bodyColor) =>
                                cabinet.edit?.({ bodyColor })
                              }
                            />
                            {box.trim > 0 && (
                              <Color
                                name="Retainer color"
                                value={box.trimColor}
                                change={(trimColor) =>
                                  cabinet.edit?.({ trimColor })
                                }
                              />
                            )}
                            {box.mount !== "flush" && (
                              <Color
                                name={
                                  box.mount === "raceway"
                                    ? "Raceway color"
                                    : "Backer color"
                                }
                                value={box.mountColor}
                                change={(mountColor) =>
                                  cabinet.edit?.({ mountColor })
                                }
                              />
                            )}
                          </>
                        )}
                      </>
                    )}
                    {!box && !flat && (
                      <Color
                        name="Return color"
                        value={values.returnColor}
                        change={(returnColor) => update({ returnColor })}
                      />
                    )}
                    <button type="button" onClick={configure}>
                      Open Composition
                    </button>
                  </>
                )}
                {menu === "styling" && text && "fontFamily" in values && (
                  <>
                    <select
                      aria-label="Typeface"
                      value={values.fontFamily}
                      onChange={(e) => {
                        const fontFamily = e.target.value;
                        text({
                          fontFamily,
                          ...(TEXT_DISPLAY_FONT_FAMILIES.some(
                            (font) => font === fontFamily,
                          )
                            ? { fontWeight: 400 }
                            : {}),
                        });
                      }}
                    >
                      {TEXT_FONT_FAMILIES.map((f) => (
                        <option key={f}>{f}</option>
                      ))}
                    </select>
                    <select
                      aria-label="Font weight"
                      value={values.fontWeight}
                      onChange={(e) =>
                        text({ fontWeight: Number(e.target.value) })
                      }
                    >
                      {TEXT_FONT_WEIGHTS.map((w) => (
                        <option
                          key={w.value}
                          value={w.value}
                          disabled={
                            w.value !== 400 &&
                            TEXT_DISPLAY_FONT_FAMILIES.some(
                              (font) => font === values.fontFamily,
                            )
                          }
                        >
                          {w.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      aria-pressed={values.stackSpacing !== undefined}
                      onClick={() =>
                        text({
                          stackSpacing:
                            values.stackSpacing === undefined ? 1.1 : undefined,
                        })
                      }
                    >
                      {values.stackSpacing === undefined
                        ? "Stack letters"
                        : "Unstack letters"}
                    </button>
                    {values.stackSpacing !== undefined ? (
                      <label className={styles.number}>
                        Line spacing
                        <input
                          type="range"
                          min={0.8}
                          max={2.5}
                          step={0.05}
                          aria-label="Line spacing"
                          value={values.stackSpacing}
                          onChange={(e) =>
                            text({ stackSpacing: e.target.valueAsNumber })
                          }
                        />
                        <output>{values.stackSpacing.toFixed(2)}</output>
                      </label>
                    ) : (
                      <label className={styles.number}>
                        Spacing
                        <input
                          type="range"
                          min={-0.05}
                          max={0.15}
                          step={0.005}
                          value={values.spacing}
                          onChange={(e) =>
                            text({ spacing: e.target.valueAsNumber })
                          }
                        />
                      </label>
                    )}
                    <label className={styles.number}>
                      Outline
                      <input
                        type="range"
                        min={0}
                        max={10}
                        step={0.1}
                        value={values.outline}
                        onChange={(e) =>
                          text({ outline: e.target.valueAsNumber })
                        }
                      />
                    </label>
                  </>
                )}
                {menu === "face" && cabinet && (
                  <input
                    disabled={host.locked}
                    type="range"
                    min={10}
                    max={200}
                    aria-label="Scale artwork"
                    value={box?.artScale}
                    onChange={(e) =>
                      cabinet.edit?.({ artScale: e.target.valueAsNumber })
                    }
                  />
                )}
                {cabinet && (menu === "layer" || menu === "more") && (
                  <>
                    {cabinet.target !== "group" && (
                      <>
                        <button
                          type="button"
                          aria-pressed={face}
                          onClick={() => {
                            cabinet.select("face");
                            setMenu("");
                          }}
                        >
                          {text ? "Text" : "Artwork"}
                        </button>
                        <button
                          type="button"
                          aria-pressed={!face}
                          onClick={() => {
                            cabinet.select("box");
                            setMenu("");
                          }}
                        >
                          Cabinet
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        cabinet.select(
                          cabinet.target === "group" ? "face" : "group",
                        );
                        setMenu("");
                      }}
                    >
                      {cabinet.target === "group" ? "Ungroup" : "Group"}
                    </button>
                  </>
                )}
                {menu === "more" && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        host.lock(!host.locked);
                        setMenu("");
                      }}
                    >
                      {host.locked ? "Unlock size" : "Lock size"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        host.node.parentElement
                          ?.querySelector<HTMLButtonElement>(
                            "[data-artwork-remove]",
                          )
                          ?.click();
                        setMenu("");
                      }}
                    >
                      Remove
                    </button>
                  </>
                )}
              </div>
            )}
          </div>,
          host.node,
        )}
    </>
  );
}
