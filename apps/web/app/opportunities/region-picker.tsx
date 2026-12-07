"use client";
import { useEffect, useId, useRef, useState } from "react";
import {
  discoveryRegionKey,
  discoveryRegionScope,
  regionLabel,
  regionSearch,
  type DiscoveryRegionDirectory,
} from "../../src/lib/opportunities/discovery-regions";
import styles from "./discovery-workspace.module.css";
export function RegionPicker({
  directory,
  value,
  onChange,
  onRetry,
}: {
  directory: DiscoveryRegionDirectory | null;
  value: string;
  onChange: (key: string) => void;
  onRetry: () => void;
}) {
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState(""),
    [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null),
    input = useRef<HTMLInputElement>(null),
    id = useId();
  const selected = directory?.regions.find(
    (row) => row.key === discoveryRegionKey(value),
  );
  const options = directory ? regionSearch(directory, query) : [];
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);
  useEffect(() => {
    if (open)
      document
        .getElementById(`${id}-${active}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [active, id, open]);
  function choose(index: number) {
    const option = options[index];
    if (option) {
      onChange(option.key);
      setOpen(false);
      setQuery("");
      input.current?.focus();
    }
  }
  return (
    <div className={styles.regionPicker} ref={ref}>
      <div className={styles.regionInput}>
        <input
          ref={input}
          role="combobox"
          aria-label="Search states and cities"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={
            open && options[active] ? `${id}-${active}` : undefined
          }
          placeholder="Search state or city"
          value={
            open
              ? query
              : selected
                ? regionLabel(selected)
                : directory
                  ? "Region not registered"
                  : "Loading regions…"
          }
          onFocus={() => {
            setOpen(true);
            setQuery("");
            setActive(0);
          }}
          onClick={() => {
            if (!open) {
              setOpen(true);
              setQuery("");
              setActive(0);
            }
          }}
          onChange={(event) => {
            setOpen(true);
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setOpen(false);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (!open) {
                setOpen(true);
                setQuery("");
                setActive(0);
              } else
                setActive((index) =>
                  Math.max(
                    0,
                    Math.min(
                      options.length - 1,
                      index + (event.key === "ArrowDown" ? 1 : -1),
                    ),
                  ),
                );
            } else if (open && event.key === "Enter") {
              event.preventDefault();
              choose(active);
            } else if (event.key === "Tab") setOpen(false);
          }}
        />
        <button
          type="button"
          aria-label="Show all states and cities"
          onClick={() => {
            input.current?.focus();
            setOpen(!open);
            setQuery("");
            setActive(0);
          }}
        >
          ⌄
        </button>
      </div>
      {open ? (
        <div className={styles.regionMenu}>
          {directory ? (
            <>
              <div className={styles.regionCount}>
                {directory.regions.filter((r) => r.type === "STATE").length}{" "}
                states / DC ·{" "}
                {
                  directory.regions.filter(
                    (r) => r.type === "CITY" || r.type === "COUNTY",
                  ).length
                }{" "}
                cities / counties
              </div>
              <ul
                role="listbox"
                id={`${id}-list`}
                aria-label="Registered states and cities"
              >
                {options.map((row, index) => {
                  const scope = discoveryRegionScope(directory, row.key);
                  const available = directory.regions.some(
                    (r) => scope.includes(r.key) && r.archivedLeadCount > 0,
                  );
                  return (
                    <li
                      role="option"
                      aria-selected={row.key === selected?.key}
                      id={`${id}-${index}`}
                      key={row.key}
                      className={
                        active === index ? styles.regionActive : undefined
                      }
                      onPointerMove={() => setActive(index)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(index)}
                    >
                      <span>
                        {regionLabel(row)}
                        <small>
                          {row.type === "STATE"
                            ? "State + registered cities"
                            : row.type === "COUNTRY"
                              ? "All registered areas"
                              : row.type === "COUNTY"
                                ? "County"
                                : "City"}
                        </small>
                      </span>
                      <small>
                        {available ? "Limited coverage" : "Not connected"}
                      </small>
                    </li>
                  );
                })}
              </ul>
              {!options.length ? (
                <p role="status">No registered region matches your search.</p>
              ) : null}
              <div className={styles.regionCount}>
                {directory.mode === "SNAPSHOT"
                  ? "Directory snapshot"
                  : "Directory updated"}{" "}
                · {new Date(directory.capturedAt).toLocaleDateString("en-US")}
              </div>
            </>
          ) : (
            <p role="status">
              Region directory is unavailable.{" "}
              <button type="button" onClick={onRetry}>
                Retry
              </button>
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
