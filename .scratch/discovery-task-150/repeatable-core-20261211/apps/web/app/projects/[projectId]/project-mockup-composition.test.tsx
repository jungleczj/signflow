import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { ProjectMockupComposition } from "./project-mockup-composition";
import {
  persistPhotoArtworkSelection,
  readPersistedPhotoArtworkSelection,
  readPhotoArtworkSelection,
  removePhotoArtworkAssignment,
} from "./photo-artwork-selection";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("exposes a keyboard-operable action to remove an artwork from this photo", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProjectMockupComposition, {
      projectId: "41",
      signId: "7",
      photoVersionId: "19",
      signName: "Fixture Sign",
      artworks: [
        {
          id: "12",
          photoVersionId: "19",
          hash: "a".repeat(64),
          contentType: "image/svg+xml",
          widthPixels: 200,
          heightPixels: 80,
          createdAt: "2026-11-01T00:00:00.000Z",
          assetUrl: "/fixture-artwork.svg",
        },
      ],
      signType: null,
      faceColor: "#F4F0E6",
      onFaceColorChange: () => {},
      raceway: false,
      onRacewayChange: () => {},
      nightView: true,
      onNightViewChange: () => {},
      busy: false,
      onUpload: async () => null,
      onGenerate: () => {},
    }),
  );

  expect(html).toContain('aria-label="Remove artwork"');
  expect(html).toContain('title="Remove artwork from the current photo"');
  expect(html).toMatch(
    /<button\b[^>]*type="button"[^>]*aria-label="Remove artwork"[^>]*>/,
  );
});

it("keeps an explicit empty assignment after removing the last artwork and reloading", () => {
  const entries = new Map<string, string>();
  const writes: string[] = [];
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value);
      writes.push(`${key}=${value}`);
    },
  };
  const key = "signflow:mockup-artworks:41:7:19";
  const availableSourceArtwork = ["12"];
  const initial = readPhotoArtworkSelection(
    storage,
    key,
    availableSourceArtwork,
  );

  const afterRemoval = removePhotoArtworkAssignment(
    storage,
    key,
    initial,
    "12",
  );

  expect(afterRemoval).toEqual([]);
  expect(entries.get(key)).toBe("[]");
  expect(
    readPhotoArtworkSelection(storage, key, availableSourceArtwork),
  ).toEqual([]);
  expect(availableSourceArtwork).toEqual(["12"]);
  expect(writes).toEqual([`${key}=[]`]);
});

it("stores artwork assignment separately for each photo", () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  };
  const firstPhotoKey = "signflow:mockup-artworks:41:7:19";
  const secondPhotoKey = "signflow:mockup-artworks:41:7:20";

  persistPhotoArtworkSelection(storage, firstPhotoKey, ["12"]);

  expect(readPhotoArtworkSelection(storage, firstPhotoKey, ["12"])).toEqual([
    "12",
  ]);
  expect(readPhotoArtworkSelection(storage, secondPhotoKey, ["22"])).toEqual([
    "22",
  ]);
});

it("distinguishes a missing assignment from an explicitly empty assignment", () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  };

  expect(
    readPersistedPhotoArtworkSelection(storage, "missing", ["12", "22"]),
  ).toBeNull();

  persistPhotoArtworkSelection(storage, "empty", []);
  expect(
    readPersistedPhotoArtworkSelection(storage, "empty", ["12", "22"]),
  ).toEqual([]);
});

it("treats corrupt saved assignment as no persisted choice", () => {
  const storage = {
    getItem: () => "{corrupt",
    setItem: () => {},
  };

  expect(
    readPersistedPhotoArtworkSelection(storage, "corrupt", ["12"]),
  ).toBeNull();
});

it("falls back to server photo assignments when a replaced local choice is stale", () => {
  const storage = {
    getItem: () => '["old-artwork"]',
    setItem: () => {},
  };
  expect(
    readPersistedPhotoArtworkSelection(storage, "photo", ["new-artwork"]),
  ).toBeNull();
});
