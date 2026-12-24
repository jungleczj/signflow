"use client";

import { useEffect, useRef, useState } from "react";
import { OpportunityDiscoveryMap } from "../../opportunities/discovery-map";
import { buildDiscoveryMapModel } from "../../opportunities/discovery-map-model";
import type { PublicOpportunityPage } from "../../opportunities/load-public-opportunities";
import styles from "./preview.module.css";

// City centers in the 975 × 610 Albers USA artwork. The underlying dots
// illustrate distribution only. Only a selected market queries the catalog.
const markets = [
  { city: "Austin", key: "US:TX:CITY:AUSTIN", x: 464, y: 498 },
  { city: "Seattle", key: "US:WA:CITY:SEATTLE", x: 98, y: 46 },
  { city: "Los Angeles", key: "US:CA:CITY:LOS_ANGELES", x: 87, y: 363 },
  { city: "Denver", key: "US:CO:CITY:DENVER", x: 343, y: 274 },
  { city: "Chicago", key: "US:IL:CITY:CHICAGO", x: 638, y: 226 },
  { city: "Atlanta", key: "US:GA:CITY:ATLANTA", x: 715, y: 405 },
  { city: "New York", key: "US:NY:CITY:NEW_YORK_CITY", x: 870, y: 216 },
];
type Market = (typeof markets)[number];

export default function LandingOpportunityMap() {
  const [market, setMarket] = useState<Market>();
  const back = useRef<HTMLButtonElement>(null);
  const lastCity = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (market) back.current?.focus({ preventScroll: true });
    else lastCity.current?.focus({ preventScroll: true });
  }, [market]);

  return (
    <main className={styles.frame}>
      {market && (
        <>
          <div className={styles.toolbar}>
            <button
              ref={back}
              type="button"
              aria-label="Back to U.S. map"
              onClick={() => setMarket(undefined)}
            >
              ← U.S. map
            </button>
            <span>
              {market.city}, {market.key.split(":")[1]}
            </span>
          </div>
          <CityMap market={market} />
        </>
      )}
      <section
        hidden={!!market}
        className={styles.overview}
        aria-label="U.S. opportunity map"
      >
        <div data-us-artwork="" className={styles.artwork}>
          {markets.map((item) => (
            <button
              type="button"
              key={item.key}
              aria-label={`Explore ${item.city}, ${item.key.split(":")[1]}`}
              className={styles.city}
              style={{
                left: `${(item.x / 975) * 100}%`,
                top: `${(item.y / 610) * 100}%`,
              }}
              onClick={(event) => {
                lastCity.current = event.currentTarget;
                setMarket(item);
              }}
            >
              <span>{item.city}</span>
            </button>
          ))}
        </div>
        <div className={styles.caption}>
          <span>Explore a city</span>
          <span>Illustrative distribution</span>
        </div>
      </section>
    </main>
  );
}

function CityMap({ market }: { market: Market }) {
  const region = encodeURIComponent(market.key);
  const workspace = `/opportunities?market=${region}&view=map`;
  const austin = market.key === "US:TX:CITY:AUSTIN";
  const [catalog, setCatalog] = useState<PublicOpportunityPage | null>();
  const [selected, setSelected] = useState<string>();

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(
          `/api/public-opportunities?scope=catalog&region=${region}`,
          { credentials: "omit", signal: controller.signal },
        );
        if (!response.ok) throw new Error("Public catalog unavailable");
        const page: PublicOpportunityPage = await response.json();
        if (
          !Array.isArray(page.items) ||
          page.nextCursor ||
          page.totalCount !== page.items.length ||
          page.degradedSources.length
        )
          throw new Error("Incomplete catalog");
        if (!controller.signal.aborted) setCatalog(page);
      } catch {
        if (!controller.signal.aborted) setCatalog(null);
      }
    }
    void load();
    return () => controller.abort();
  }, [region]);

  return (
    <div className={styles.local}>
      {catalog ? (
        <OpportunityDiscoveryMap
          illustrateAustin={austin}
          records={catalog.items}
          selectedId={selected}
          onSelect={(id) => {
            if (selected === id) {
              window.open(
                workspace + "&selected=" + encodeURIComponent(id),
                "_top",
              );
            } else setSelected(id);
          }}
        />
      ) : (
        <div className={styles.placeholder} data-austin={austin || undefined}>
          <span role="status" className={styles.status}>
            {catalog === undefined
              ? `Loading ${market.city} opportunities…`
              : `${market.city} opportunities are temporarily unavailable.`}
          </span>
          {austin && <small>City of Austin</small>}
        </div>
      )}
      {catalog !== undefined &&
        !buildDiscoveryMapModel(catalog?.items ?? []).points.length && (
          <a className={styles.link} href={workspace} target="_top">
            Explore opportunities →
          </a>
        )}
    </div>
  );
}
