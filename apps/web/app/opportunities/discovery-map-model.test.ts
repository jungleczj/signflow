import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { opportunityTestRecord } from "./opportunity.test-fixture";
import { OpportunityDiscoveryMap } from "./discovery-map";
import {
  buildDiscoveryMapModel,
  clusterDiscoveryPoints,
  fitDiscoveryMap,
  panDiscoveryMap,
  projectDiscoveryPoint,
  visibleDiscoveryTiles,
} from "./discovery-map-model";

const size = { width: 768, height: 512 };
const view = { latitude: 30.2672, longitude: -97.7431, zoom: 14 };

describe("discovery map model", () => {
  it("uses only source-backed actual coordinates and preserves unknown scores", () => {
    const model = buildDiscoveryMapModel([
      opportunityTestRecord("valid"),
      { ...opportunityTestRecord("missing"), latitude: null },
      { ...opportunityTestRecord("invalid"), latitude: Number.NaN },
      { ...opportunityTestRecord("unbacked"), evidence: [] },
      { ...opportunityTestRecord("unknown"), score: null },
    ]);
    expect(model.points.map((point) => point.id)).toEqual(["valid", "unknown"]);
    expect(model.points[0]).toMatchObject({
      latitude: 30.27,
      longitude: -97.74,
    });
    expect(model.points[1]?.score).toBeNull();
    expect(model.omittedCount).toBe(3);
  });

  it("gives hot, review, and lower-quality points the agreed diameters", () => {
    expect(
      buildDiscoveryMapModel(
        [75, 55, 54].map((score) => ({
          ...opportunityTestRecord(String(score)),
          score,
        })),
      ).points.map((point) => point.diameter),
    ).toEqual([54, 40, 28]);
  });

  it("does not fabricate a default place or request tiles without mappable data", () => {
    expect(fitDiscoveryMap([], size)).toBeNull();
    expect(visibleDiscoveryTiles(null, size)).toEqual([]);
    expect(visibleDiscoveryTiles(view, { width: 0, height: 512 })).toEqual([]);
  });

  it("fits the actual locations within the visible map with room for pins", () => {
    const points = buildDiscoveryMapModel([
      { ...opportunityTestRecord("north"), latitude: 30.3, longitude: -97.78 },
      { ...opportunityTestRecord("south"), latitude: 30.24, longitude: -97.7 },
    ]).points;
    const fitted = fitDiscoveryMap(points, size);
    expect(fitted).not.toBeNull();
    if (!fitted) throw new Error("Expected an actual-points viewport");
    expect(fitted.latitude).toBeCloseTo(30.27, 2);
    expect(fitted.longitude).toBeCloseTo(-97.74, 2);
    const center = projectDiscoveryPoint(
      fitted.latitude,
      fitted.longitude,
      fitted.zoom,
    );
    for (const point of points) {
      const position = projectDiscoveryPoint(
        point.latitude,
        point.longitude,
        fitted.zoom,
      );
      expect(Math.abs(position.x - center.x)).toBeLessThan(size.width / 2 - 32);
      expect(Math.abs(position.y - center.y)).toBeLessThan(
        size.height / 2 - 32,
      );
    }
  });

  it("builds only intersecting standard OSM tiles without prefetch or credentials", () => {
    const tiles = visibleDiscoveryTiles(
      { latitude: 0, longitude: 0, zoom: 2 },
      { width: 256, height: 256 },
    );
    expect(tiles.map((tile) => tile.url).sort()).toEqual([
      "https://tile.openstreetmap.org/2/1/1.png",
      "https://tile.openstreetmap.org/2/1/2.png",
      "https://tile.openstreetmap.org/2/2/1.png",
      "https://tile.openstreetmap.org/2/2/2.png",
    ]);
    expect(
      tiles.every(
        (tile) =>
          tile.left < 256 &&
          tile.left + 256 > 0 &&
          tile.top < 256 &&
          tile.top + 256 > 0,
      ),
    ).toBe(true);
  });

  it("clusters nearby points once and keeps a selected point individually accessible", () => {
    const points = buildDiscoveryMapModel([
      { ...opportunityTestRecord("a"), latitude: 30.2672, longitude: -97.7431 },
      { ...opportunityTestRecord("b"), latitude: 30.2673, longitude: -97.743 },
      { ...opportunityTestRecord("far"), latitude: 30.28, longitude: -97.76 },
    ]).points;
    const groups = clusterDiscoveryPoints(points, view, size);
    expect(
      groups
        .find((group) => group.points.length > 1)
        ?.points.map((point) => point.id)
        .sort(),
    ).toEqual(["a", "b"]);
    expect(
      clusterDiscoveryPoints(points, view, size, "a").some(
        (group) => group.points.length === 1 && group.points[0]?.id === "a",
      ),
    ).toBe(true);
    expect(
      clusterDiscoveryPoints(points, { ...view, zoom: 19 }, size).every(
        (group) => group.points.length === 1,
      ),
    ).toBe(true);
  });

  it("pans by screen distance without changing data coordinates or zoom", () => {
    const next = panDiscoveryMap(view, 100, -50);
    expect(next.zoom).toBe(14);
    expect(next.longitude).toBeLessThan(view.longitude);
    expect(next.latitude).toBeLessThan(view.latitude);
    const previousPixel = projectDiscoveryPoint(
      view.latitude,
      view.longitude,
      view.zoom,
    );
    const nextPixel = projectDiscoveryPoint(
      next.latitude,
      next.longitude,
      next.zoom,
    );
    expect(nextPixel.x).toBeCloseTo(previousPixel.x - 100, 5);
    expect(nextPixel.y).toBeCloseTo(previousPixel.y + 50, 5);
  });
});

describe("OpportunityDiscoveryMap", () => {
  it("shows the selected sourced opportunity in a compact summary with a list-details action", () => {
    const selected = {
      ...opportunityTestRecord("selected"),
      businessName: "Example & Corner",
      signal: "Tenant improvement",
      address: "120 Example St, Austin, TX 78701",
      score: 82,
    };
    const html = renderToStaticMarkup(
      createElement(OpportunityDiscoveryMap, {
        records: [opportunityTestRecord("other"), selected],
        selectedId: "selected",
        onSelect() {},
      }),
    );
    expect(html).toContain('data-map-summary="selected"');
    expect(html).toContain("Tenant improvement");
    expect(html).toContain("Example &amp; Corner");
    expect(html).toContain("120 Example St, Austin, TX 78701");
    expect(html).toContain("82 · Priority score");
    expect(html).toContain("View details");
    expect(html).toContain('data-map-details="selected"');
    expect(html).toContain(
      'aria-label="View details for Example &amp; Corner in the opportunity list"',
    );
  });

  it("keeps an unknown score explicit in the selected summary", () => {
    const html = renderToStaticMarkup(
      createElement(OpportunityDiscoveryMap, {
        records: [{ ...opportunityTestRecord("unscored"), score: null }],
        selectedId: "unscored",
        onSelect() {},
      }),
    );
    expect(html).toContain('data-map-summary="unscored"');
    expect(html).toContain("Score unavailable");
    expect(html).not.toContain("0 · Priority score");
  });

  it("does not show a summary for a selected record that cannot be mapped", () => {
    const html = renderToStaticMarkup(
      createElement(OpportunityDiscoveryMap, {
        records: [
          opportunityTestRecord("valid"),
          { ...opportunityTestRecord("missing"), latitude: null },
        ],
        selectedId: "missing",
        onSelect() {},
      }),
    );
    expect(html).not.toContain("data-map-summary");
  });

  it("explains unmappable records without requesting a basemap", () => {
    const html = renderToStaticMarkup(
      createElement(OpportunityDiscoveryMap, {
        records: [{ ...opportunityTestRecord("missing"), latitude: null }],
        onSelect() {},
      }),
    );
    expect(html).toContain("No mapped opportunities");
    expect(html).toContain("source evidence or valid coordinates");
    expect(html).not.toContain("tile.openstreetmap.org");
    expect(html).not.toContain("<img");
  });

  it("offers accessible map controls and attribution for sourced locations", () => {
    const html = renderToStaticMarkup(
      createElement(OpportunityDiscoveryMap, {
        records: [opportunityTestRecord("valid")],
        onSelect() {},
      }),
    );
    expect(html).toContain('aria-label="Opportunity map"');
    expect(html).toContain('aria-label="Zoom in"');
    expect(html).toContain('aria-label="Zoom out"');
    expect(html).toContain('aria-label="Reset map"');
    expect(html).toContain("OpenStreetMap");
    expect(html).toContain("contributors");
    expect(html).not.toContain("iframe");
  });
});
