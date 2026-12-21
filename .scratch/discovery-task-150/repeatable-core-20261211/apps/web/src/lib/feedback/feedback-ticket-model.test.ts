import { describe, expect, it } from "vitest";

import {
  FEEDBACK_LIMITS,
  attachmentExtensionFor,
  feedbackAttachmentIssue,
  normalizeFeedbackDescription,
  normalizeFeedbackSubject,
  parseFeedbackNotify,
  parseFeedbackPriority,
  parseFeedbackType,
  safeAttachmentFileName,
  sanitizeFeedbackContext,
} from "./feedback-ticket-model";

describe("feedback ticket model", () => {
  it("parses only the documented type and priority values", () => {
    expect(parseFeedbackType("Bug")).toBe("Bug");
    expect(parseFeedbackType(" bug ")).toBeNull();
    expect(parseFeedbackPriority("Urgent")).toBe("Urgent");
    expect(parseFeedbackPriority("High")).toBe("High");
    expect(parseFeedbackPriority("Medium")).toBe("Medium");
    expect(parseFeedbackPriority("Low")).toBe("Low");
    expect(parseFeedbackPriority("Normal")).toBeNull();
  });

  it("enforces subject and description bounds", () => {
    expect(normalizeFeedbackSubject("  Sign code lookup failed  ")).toBe(
      "Sign code lookup failed",
    );
    expect(normalizeFeedbackSubject("x".repeat(FEEDBACK_LIMITS.subject + 1))).toBeNull();
    expect(
      normalizeFeedbackDescription("The card did not load the three values."),
    ).toBe("The card did not load the three values.");
    expect(
      normalizeFeedbackDescription("x".repeat(FEEDBACK_LIMITS.description + 1)),
    ).toBeNull();
  });

  it("normalizes the notify switch from form values", () => {
    expect(parseFeedbackNotify("on")).toBe(true);
    expect(parseFeedbackNotify("false")).toBe(false);
    expect(parseFeedbackNotify(null)).toBe(false);
    expect(parseFeedbackNotify("sometimes")).toBeNull();
  });

  it("validates attachment type, per-file size, and total size", () => {
    expect(attachmentExtensionFor("image/jpeg")).toBe("jpg");
    expect(attachmentExtensionFor("text/plain")).toBeNull();
    expect(
      feedbackAttachmentIssue({ type: "image/png", size: 1024 }, 0),
    ).toBeNull();
    expect(
      feedbackAttachmentIssue(
        { type: "image/png", size: FEEDBACK_LIMITS.attachmentBytes + 1 },
        0,
      ),
    ).toBe("FEEDBACK_ATTACHMENT_TOO_LARGE");
    expect(
      feedbackAttachmentIssue(
        { type: "application/pdf", size: FEEDBACK_LIMITS.attachmentBytes },
        1,
      ),
    ).toBe("FEEDBACK_TOTAL_ATTACHMENTS_TOO_LARGE");
  });

  it("sanitizes filenames and drops unexpected diagnostic context", () => {
    expect(safeAttachmentFileName("C:\\fakepath\\screen shot.png")).toBe(
      "screen shot.png",
    );
    const result = sanitizeFeedbackContext(
      JSON.stringify({
        route: "/projects/12/mockups/new?signId=41",
        projectId: 12,
        secret: "drop-me",
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.route).toBe("/projects/12/mockups/new?signId=41");
    expect(result.value.projectId).toBe("12");
    expect(result.value).not.toHaveProperty("secret");
    expect(sanitizeFeedbackContext("not json").ok).toBe(false);
  });
});
