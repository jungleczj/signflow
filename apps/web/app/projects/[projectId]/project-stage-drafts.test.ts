import { describe, expect, it } from "vitest";

import {
  gateProjectStageDraft,
  projectStageDraftFromEvents,
} from "./project-stage-drafts";

describe("Project persisted stage artifacts", () => {
  it("invalidates a deleted Sign's selected concept without changing Survey answers", () => {
    const state = projectStageDraftFromEvents(
      [
        {
          milestone: "survey_complete",
          metadata: { measurementReference: "24 ft", conditions: "Brick" },
        },
        {
          milestone: "concept_selected",
          metadata: {
            signId: "4",
            conceptName: "Option A",
            accuracy: "FIELD_CALIBRATED",
            pricingReady: true,
          },
        },
      ],
      new Set(["5"]),
    );
    expect(state.survey.saved).toBe(true);
    expect(state.mockup.selectedConcept).toBe("");
    expect(state.mockup.pricingReady).toBe(false);
    expect(state.proposal.ready).toBe(false);
  });

  it("keeps a newly selected concept after an earlier Sign deletion", () => {
    const state = projectStageDraftFromEvents(
      [
        {
          milestone: "concept_selected",
          metadata: {
            signId: "4",
            conceptName: "Option A",
            pricingReady: true,
            accuracy: "FIELD_CALIBRATED",
          },
        },
        {
          milestone: "concept_selected",
          metadata: {
            signId: "5",
            conceptName: "Option B",
            pricingReady: true,
            accuracy: "FIELD_CALIBRATED",
          },
        },
      ],
      new Set(["5"]),
    );
    expect(state.mockup.selectedConcept).toBe("Option B");
    expect(state.mockup.pricingReady).toBe(true);
  });

  it("derives the visible workflow only from persisted stage events", () => {
    const state = projectStageDraftFromEvents([
      {
        milestone: "survey_complete",
        metadata: {
          measurementReference: "Storefront width 24 ft",
          conditions: "Brick facade",
        },
      },
      {
        milestone: "concept_selected",
        metadata: {
          conceptName: "Channel letters · option A",
          conceptVersionId: "22",
          accuracy: "FIELD_CALIBRATED",
          pricingReady: true,
        },
      },
      {
        milestone: "proposal_published",
        metadata: { priceCents: 125000, published: true },
      },
    ]);

    expect(state.survey.saved).toBe(true);
    expect(state.mockup.selectedConcept).toBe("Channel letters · option A");
    expect(state.mockup.pricingReady).toBe(true);
    expect(state.proposal.priceCents).toBe(125000);
    expect(state.proposal.executed).toBe(false);
    expect(state.handoff.ready).toBe(false);
  });

  it("does not treat a visual-only concept or legacy name field as firm-pricing evidence", () => {
    const state = projectStageDraftFromEvents([
      {
        milestone: "concept_selected",
        metadata: {
          conceptName: "Visual option",
          conceptVersionId: "22",
          accuracy: "VISUAL_ONLY",
          pricingReady: false,
        },
      },
    ]);
    expect(state.mockup.selectedConcept).toBe("Visual option");
    expect(state.proposal.ready).toBe(false);
  });

  it("requires an executed-agreement event before Handoff", () => {
    const state = projectStageDraftFromEvents([
      { milestone: "agreement_executed", metadata: {} },
      { milestone: "handoff_released", metadata: {} },
    ]);
    expect(state.handoff).toEqual({ ready: true, released: true });
  });

  it("revokes unpublished Proposal readiness when current Survey or firm-pricing evidence is lost", () => {
    const draft = projectStageDraftFromEvents([
      {
        milestone: "survey_complete",
        metadata: { measurementReference: "12 ft", conditions: "Brick" },
      },
      {
        milestone: "concept_selected",
        metadata: {
          conceptName: "Option A",
          accuracy: "FIELD_CALIBRATED",
          pricingReady: true,
        },
      },
    ]);
    expect(draft.proposal.ready).toBe(true);
    expect(
      gateProjectStageDraft(draft, {
        surveyComplete: false,
        currentPricingReady: true,
      }).proposal.ready,
    ).toBe(false);
    expect(
      gateProjectStageDraft(draft, {
        surveyComplete: true,
        currentPricingReady: false,
      }).proposal.ready,
    ).toBe(false);
  });

  it("keeps a published Proposal and executed Handoff visible after current Survey evidence changes", () => {
    const draft = projectStageDraftFromEvents([
      {
        milestone: "survey_complete",
        metadata: { measurementReference: "12 ft", conditions: "Brick" },
      },
      {
        milestone: "concept_selected",
        metadata: {
          conceptName: "Option A",
          accuracy: "FIELD_CALIBRATED",
          pricingReady: true,
        },
      },
      {
        milestone: "proposal_published",
        metadata: { priceCents: 125000, published: true },
      },
      { milestone: "agreement_executed", metadata: {} },
    ]);
    const gated = gateProjectStageDraft(draft, {
      surveyComplete: false,
      currentPricingReady: false,
    });
    expect(gated.proposal).toMatchObject({
      ready: true,
      published: true,
      executed: true,
    });
    expect(gated.handoff.ready).toBe(true);
  });
});
