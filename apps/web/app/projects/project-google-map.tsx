"use client";

import { useMemo, useState } from "react";

import {
  buildProjectGoogleMapsEmbedUrl,
  type ProjectMapLocation,
} from "./project-map-model";

export function ProjectGoogleMap({
  location,
  title,
}: Readonly<{ location: ProjectMapLocation; title: string }>) {
  const [failed, setFailed] = useState(false);
  const apiKey =
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_API_KEY ??
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const embedUrl = useMemo(() => {
    try {
      return buildProjectGoogleMapsEmbedUrl(apiKey, location);
    } catch {
      return null;
    }
  }, [apiKey, location]);

  if (!embedUrl || failed) {
    return (
      <div className="project-google-map-state" role="status">
        <strong>Google satellite map unavailable</strong>
        <span>
          Enter the complete Project address, then try Find address again.
        </span>
      </div>
    );
  }

  return (
    <iframe
      className="project-google-map-frame"
      title={`Google satellite map for ${title}`}
      src={embedUrl}
      loading="lazy"
      allowFullScreen
      referrerPolicy="no-referrer-when-downgrade"
      onError={() => setFailed(true)}
    />
  );
}
