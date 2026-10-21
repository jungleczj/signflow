import { describe, expect, it } from "vitest";

import { projectCreationFailureMessage } from "./project-creation-feedback";

describe("projectCreationFailureMessage", () => {
  it("keeps the stable error code and trace visible without clearing the form", () => {
    expect(
      projectCreationFailureMessage(
        "PROJECT_DATABASE_CONSTRAINT",
        "trace-project-create",
      ),
    ).toBe(
      "Project was not created (PROJECT_DATABASE_CONSTRAINT). Your entries are still here. Trace trace-project-create.",
    );
  });
});
