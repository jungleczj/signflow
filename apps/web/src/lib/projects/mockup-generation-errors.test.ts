import { describe, expect, it } from "vitest";
import { safeMockupDbCode } from "./mockup-generation-errors";

describe("mockup database error sanitization", () => {
  it("maps missing RPC to a deploy action without exposing PostgREST detail", () => {
    expect(
      safeMockupDbCode({
        code: "PGRST202",
        message: "Could not find api.start_mockup_generation",
        details: "sensitive schema detail",
      }),
    ).toBe("MOCKUP_SCHEMA_NOT_DEPLOYED");
  });

  it("only preserves bounded mockup codes", () => {
    expect(safeMockupDbCode({ message: "MOCKUP_MODEL_NOT_APPROVED" })).toBe(
      "MOCKUP_MODEL_NOT_APPROVED",
    );
    expect(safeMockupDbCode({ message: "secret@example.com" })).toBe(
      "MOCKUP_DATABASE_FAILED",
    );
  });
});
