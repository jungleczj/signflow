"use client";

import { useEffect, useMemo, useState } from "react";

import type { OpportunityRecord } from "../../src/lib/opportunities/read-model";
import {
  buildGoogleMapModel,
  buildGoogleMapsEmbedUrl,
  type GoogleOpportunityMarker,
} from "./google-map-model";

type MapStatus = "LOADING" | "READY" | "ERROR";

export function OpportunityMap({
  records,
  selectedId,
  preview,
  livePublic,
}: Readonly<{
  records: readonly OpportunityRecord[];
  selectedId?: string;
  preview: boolean;
  livePublic: boolean;
}>) {
  const model = useMemo(() => buildGoogleMapModel(records), [records]);
  const selected =
    model.markers.find((marker) => marker.id === selectedId) ??
    model.markers[0];

  if (!selected) {
    return (
      <MapMessage
        title="No mapped opportunities"
        detail={
          records.length
            ? `${model.omittedCount} opportunities do not yet have valid coordinates.`
            : "Verified opportunities with coordinates will appear here."
        }
      />
    );
  }

  return (
    <GoogleEmbedOpportunityMap
      selected={selected}
      omittedCount={model.omittedCount}
      frozenPublicSnapshot={preview}
      livePublicFeed={livePublic}
    />
  );
}

function GoogleEmbedOpportunityMap({
  selected,
  omittedCount,
  frozenPublicSnapshot,
  livePublicFeed,
}: Readonly<{
  selected: GoogleOpportunityMarker;
  omittedCount: number;
  frozenPublicSnapshot: boolean;
  livePublicFeed: boolean;
}>) {
  const apiKey =
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_API_KEY ??
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const [status, setStatus] = useState<MapStatus>("LOADING");
  const embedUrl = buildGoogleMapsEmbedUrl(apiKey, selected);

  useEffect(() => {
    setStatus("LOADING");
    const boundedLoading = window.setTimeout(() => {
      setStatus((current) => (current === "LOADING" ? "READY" : current));
    }, 2_000);
    return () => window.clearTimeout(boundedLoading);
  }, [embedUrl]);

  return (
    <section className="map-panel" role="region" aria-label="Opportunity map">
      <iframe
        key={embedUrl}
        className="google-map-canvas"
        title={`Google Map for ${selected.businessName}`}
        src={embedUrl}
        loading="lazy"
        allowFullScreen
        referrerPolicy="no-referrer-when-downgrade"
        onLoad={() => setStatus("READY")}
        onError={() => setStatus("ERROR")}
      />

      {status === "LOADING" ? (
        <div className="map-status" role="status">
          Loading Google Map…
        </div>
      ) : null}
      {status === "ERROR" ? (
        <div className="map-status error" role="alert">
          <strong>Google Maps Embed API is unavailable.</strong>
          <span>
            Check the selected source address and Google Maps availability.
          </span>
        </div>
      ) : null}

      {status === "READY" && omittedCount ? (
        <p className="map-coordinate-note" role="status">
          {omittedCount} {omittedCount === 1 ? "result has" : "results have"} no
          valid coordinates
        </p>
      ) : null}
      {status === "READY" && frozenPublicSnapshot ? (
        <p className="demo-map-label" role="status">
          Frozen Austin public-data snapshot · Google Maps
        </p>
      ) : null}
      {status === "READY" && livePublicFeed ? (
        <p className="demo-map-label" role="status">
          Live public-source opportunity feed · Google Maps
        </p>
      ) : null}
    </section>
  );
}

function MapMessage({
  title,
  detail,
}: Readonly<{ title: string; detail: string }>) {
  return (
    <section
      className="map-panel map-empty"
      role="region"
      aria-label="Opportunity map"
    >
      <div role="status">
        <strong>{title}</strong>
        <span>{detail}</span>
      </div>
    </section>
  );
}
