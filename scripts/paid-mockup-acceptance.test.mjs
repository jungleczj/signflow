import assert from "node:assert/strict";
import test from "node:test";
import {
  mockupAcceptanceFacts,
  runPaidMockupAcceptance,
} from "../tests/e2e/paid-mockup-acceptance.mjs";

test("paid acceptance evidence excludes signed credentials, account fields and raw review prose", () => {
  const output = mockupAcceptanceFacts({
    job: {
      id: "42",
      status: "MANUAL_REVIEW",
      autoRefine: true,
      errorCode: "MOCKUP_BEST_CANDIDATE_REVIEW_REQUIRED",
      dayUrl: `https://storage.example/${"a".repeat(64)}?token=private-signed-token`,
      email: "private@example.invalid",
      spec: { text: "private prose" },
      review: { reason: "untrusted prose" },
      cardElements: [
        { confirmedDimensions: { widthInches: 20, heightInches: 8 } },
      ],
    },
  });
  assert.equal(output.dayHash, "a".repeat(64));
  assert.equal(output.measuredCards, 1);
  assert.doesNotMatch(
    JSON.stringify(output),
    /token|email|private|untrusted|https:/,
  );
});

test("unauthorized or unsigned-in acceptance fails before any paid action", async () => {
  let submissions = 0;
  const page = {
    url: () => "https://signflow.cn/projects/18/mockups/new?signId=47",
    getByRole: () => ({ count: async () => 1 }),
  };
  const options = {
    authorization: "OWNER_APPROVED_ONE_PAID_JOURNEY",
    projectId: "18",
    signId: "47",
    submit: async () => submissions++,
  };
  await assert.rejects(
    runPaidMockupAcceptance(page, { ...options, authorization: "" }),
    /PAID_JOURNEY_NOT_AUTHORIZED/,
  );
  await assert.rejects(
    runPaidMockupAcceptance(page, options),
    /PAID_JOURNEY_LOGIN_REQUIRED/,
  );
  assert.equal(submissions, 0);
});
