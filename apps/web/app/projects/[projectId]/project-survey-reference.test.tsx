import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
}));

import { ProjectSurveyReference } from "./project-survey-reference";
import { hasCoreMeasurement } from "./survey-photo-dialog";

(globalThis as typeof globalThis & { React: typeof React }).React = React;

it("requires a positive Width or Height core measurement before hiding the thumbnail prompt", () => {
  const measurement = {
    id: "00000000-0000-4000-8000-000000000501",
    photoVersionId: "91",
    start: { x: 0.25, y: 0.5 },
    end: { x: 0.75, y: 0.5 },
    dimension: "WIDTH" as const,
    length: 0,
    unit: "IN" as const,
    notes: "Storefront reference",
    core: true,
  };

  expect(hasCoreMeasurement([measurement])).toBe(false);
  expect(hasCoreMeasurement([{ ...measurement, length: 48 }])).toBe(true);
  expect(
    hasCoreMeasurement([{ ...measurement, dimension: "HEIGHT", length: 33 }]),
  ).toBe(true);
  expect(
    hasCoreMeasurement([
      { ...measurement, dimension: "HEIGHT", length: 33, core: false },
    ]),
  ).toBe(false);
});

it("shows Ready for a current core Height measurement despite downstream calibration review", () => {
  const props = {
      projectName: "Main storefront",
      projectStatusLabel: "Proposal Ready",
      projectId: "41",
      address: "100 Main St",
      signs: [
        {
          id: "12",
          name: "Wall sign",
          color: "#2563eb",
          shape: "WALL",
          border: false,
          pinLabel: "A",
        },
      ],
      assets: {
        projectId: "41",
        organizationId: "7",
        surveyPhotoCounts: {
          activePhotos: 1,
          measuredPhotos: 1,
          coreMeasuredPhotos: 1,
        },
        imageCleanup: null,
        signs: [
          {
            id: "12",
            name: "Wall sign",
            photos: [
              {
                id: "91",
                hash: "a".repeat(64),
                contentType: "image/jpeg",
                widthPixels: 1200,
                heightPixels: 800,
                createdAt: "2026-10-06T00:00:00Z",
                assetUrl: "/photo-91",
              },
            ],
            measurements: [
              {
                id: "92",
                photoVersionId: "91",
                accuracy: "CALIBRATION_REVIEW_REQUIRED",
                pixelsPerInch: 10,
                realLengthInches: 120,
                verificationErrorPercent: null,
                dimensionKind: "HEIGHT",
                coreMeasurement: true,
                createdAt: "2026-10-06T00:01:00Z",
              },
            ],
            artworks: [],
            cleanups: [],
            concepts: [],
          },
        ],
      },
      busy: false,
      error: null,
      onUpload: vi.fn(),
      onOpenSign: vi.fn(),
      onBack: vi.fn(),
      onPhotoChanged: vi.fn(async () => undefined),
    } as const;
  const html = renderToStaticMarkup(React.createElement(ProjectSurveyReference, props));

  expect(html).toContain(">Ready</span>");
  expect(html).toContain("Project status: Proposal Ready");
  expect(html).toContain("1<small>/1</small>");
  expect(html).not.toContain("Calibration review required");

  // A current Survey detail removed the core line. The Mockup snapshot
  // still carries the earlier calibration until that projection catches up.
  const afterRemoval = renderToStaticMarkup(
    React.createElement(ProjectSurveyReference, {
      ...props,
      projectStatusLabel: "Survey in Progress",
      currentSurveyEvidence: {
        readySignCount: 0,
        photos: [{
          assignedSignId: "12",
          photo: props.assets.signs[0].photos[0],
          measurements: [],
          ready: false,
        }],
      },
    }),
  );
  expect(afterRemoval).toContain(">Needs calibration</span>");
  expect(afterRemoval).toContain("0<small>/1</small>");
  expect(afterRemoval).not.toContain(">Ready</span>");
});

it("offers camera or gallery on mobile instead of forcing the camera", () => {
  const html = renderToStaticMarkup(
    React.createElement(ProjectSurveyReference, {
      projectName: "Main storefront",
      projectId: "41",
      address: "100 Main St",
      signs: [
        {
          id: "12",
          name: "Wall sign",
          color: "#2563eb",
          shape: "WALL",
          border: false,
          pinLabel: "A",
        },
      ],
      assets: {
        projectId: "41",
        organizationId: "7",
        surveyPhotoCounts: {
          activePhotos: 0,
          measuredPhotos: 0,
          coreMeasuredPhotos: 0,
        },
        imageCleanup: null,
        signs: [
          {
            id: "12",
            name: "Wall sign",
            photos: [],
            measurements: [],
            artworks: [],
            cleanups: [],
            concepts: [],
          },
        ],
      },
      busy: false,
      error: null,
      onUpload: vi.fn(),
      onOpenSign: vi.fn(),
      onBack: vi.fn(),
      onPhotoChanged: vi.fn(async () => undefined),
    }),
  );

  expect(html).toContain("Take Photo");
  expect(html).not.toContain("capture=");
  expect(html).toContain("Take or choose a photo for Wall sign");
  expect(html).toContain("Take or choose a general project photo");
  expect(html.match(/type="file"/g)?.length).toBe(4);
});
