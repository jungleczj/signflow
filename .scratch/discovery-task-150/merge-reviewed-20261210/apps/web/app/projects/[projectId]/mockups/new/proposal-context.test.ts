import { expect, it } from "vitest";
import {
  proposalProjectContext,
  proposalSignLocation,
} from "./proposal-context";

it("never guesses a site when the single-project-site contract is ambiguous", () => {
  const context = proposalProjectContext({
    sites: [
      {
        id: "1",
        region: "TX",
        city: "Austin",
        country_code: "US",
        address_line_1: "Site one",
      },
      {
        id: "2",
        region: "PA",
        city: "Pittsburgh",
        country_code: "US",
        address_line_1: "Site two",
      },
    ],
    signs: [
      { id: "8", project_site_id: "1" },
      { id: "9", project_site_id: "2" },
      { id: "10", project_site_id: "404" },
    ],
    stageEvents: [],
  });
  expect(proposalSignLocation(context, "8")).toBeNull();
  expect(proposalSignLocation(context, "9")).toBeNull();
  expect(proposalSignLocation(context, "10")).toBeNull();
  expect(proposalSignLocation(context, "999")).toBeNull();
});

it("uses a single project site only for a known Sign and keeps persisted proposal truth separate from clicks", () => {
  const context = proposalProjectContext({
    sites: [{ id: "1", region: "UT", country_code: "US" }],
    signs: [{ id: "8" }, { id: "9" }],
    stageEvents: [{ milestone: "concept_selected", metadata: {} }],
  });
  expect(proposalSignLocation(context, "8")?.state).toBe("UT");
  expect(proposalSignLocation(context, "9")?.state).toBe("UT");
  expect(context.proposalExists).toBe(false);
  expect(
    proposalProjectContext({
      ...context,
      stageEvents: [
        { milestone: "proposal_published", metadata: { priceCents: 12300 } },
      ],
    }).proposalExists,
  ).toBe(true);
  expect(proposalProjectContext(null).proposalExists).toBe(false);
});

it("does not read a state abbreviation out of a freeform address", () => {
  const context = proposalProjectContext({
    sites: [
      { id: "1", address_line_1: "123 State Road, IN", country_code: "US" },
    ],
    signs: [{ id: "8" }],
  });
  expect(proposalSignLocation(context, "8")?.state).toBeNull();
});

it("carries the project version for workflow actions", () => {
  expect(
    proposalProjectContext({ project: { version: 132 }, sites: [], signs: [] })
      .version,
  ).toBe(132);
  expect(
    proposalProjectContext({ project: { version: "9" }, sites: [], signs: [] })
      .version,
  ).toBe(9);
  expect(
    proposalProjectContext({ project: {}, sites: [], signs: [] }).version,
  ).toBeNull();
});
