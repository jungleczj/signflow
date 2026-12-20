import { createHash } from "node:crypto";
import { expect, it, vi } from "vitest";
import {
  imageModelRequestRecord,
  persistImageModelRequest,
} from "./image-model-request-record";

const profile = {
  routeKey: "image.mockup.generate",
  provider: "GOOGLE" as const,
  modelId: "registered-image-model",
};
it("keeps every final text part in its exact order while retaining only hashes of images", () => {
  const body = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [
          { text: "Complete assembled instruction\nDo not reshape the face." },
          { text: "ARTWORK image:" },
          { inlineData: { mimeType: "image/png", data: "aW1hZ2U=" } },
          { text: "LAST REVIEW: restore the original corner radius." },
        ],
      },
    ],
    generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
  });
  const record = imageModelRequestRecord(profile, body);
  expect(record.textParts).toEqual([
    {
      index: 0,
      role: "user",
      text: "Complete assembled instruction\nDo not reshape the face.",
    },
    { index: 1, role: "user", text: "ARTWORK image:" },
    {
      index: 3,
      role: "user",
      text: "LAST REVIEW: restore the original corner radius.",
    },
  ]);
  expect(record.promptText).toBe(
    record.textParts.map((part) => part.text).join("\n\n"),
  );
  expect(record.requestHash).toBe(
    createHash("sha256").update(body).digest("hex"),
  );
  expect(record.imageInputs).toEqual([
    {
      index: 2,
      role: "user",
      label: "ARTWORK image",
      mimeType: "image/png",
      hash: createHash("sha256").update("image").digest("hex"),
      byteLength: 5,
    },
  ]);
  expect(JSON.stringify(record)).not.toContain("aW1hZ2U=");
  expect(record.requestOptions).toEqual({
    generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
  });
});
it("records cleanup interaction text and schema without copying arbitrary transport fields", () => {
  const body = JSON.stringify({
    model: profile.modelId,
    input: [
      { type: "text", text: "Remove only the sign." },
      { type: "image", mime_type: "image/jpeg", data: "Ynl0ZXM=" },
    ],
    response_format: { type: "text", schema: { type: "OBJECT" } },
    generation_config: { max_output_tokens: 1024 },
    store: false,
    headers: { Authorization: "do-not-store" },
  });
  const record = imageModelRequestRecord(profile, body);
  expect(record.promptText).toBe("Remove only the sign.");
  expect(record.imageInputs[0]).toMatchObject({
    index: 1,
    mimeType: "image/jpeg",
    byteLength: 5,
  });
  expect(JSON.stringify(record)).not.toContain("do-not-store");
  expect(record.requestOptions.store).toBe(false);
});
it("gives identical repeated requests separate identities and rejects unknown image/part formats", () => {
  const body = JSON.stringify({
    contents: [{ parts: [{ text: "Exact prompt" }] }],
  });
  const first = imageModelRequestRecord(profile, body),
    second = imageModelRequestRecord(profile, body);
  expect(first.requestId).not.toBe(second.requestId);
  expect(first.requestHash).toBe(second.requestHash);
  expect(() =>
    imageModelRequestRecord(
      profile,
      JSON.stringify({ contents: [{ parts: [{ fileData: {} }] }] }),
    ),
  ).toThrow("AI_PROMPT_REQUEST_INVALID");
});

it("copies only registry model identity rather than the entire runtime profile", () => {
  const runtimeProfile = {
    ...profile,
    endpoint: "https://provider.example/model",
    apiKey: "never-copy-this",
    fallbackProfiles: [],
    timeoutMs: 90000,
  };
  const record = imageModelRequestRecord(
    runtimeProfile,
    JSON.stringify({ contents: [{ parts: [{ text: "Final prompt" }] }] }),
  );
  expect(Object.keys(record).sort()).toEqual(
    [
      "requestId",
      "routeKey",
      "provider",
      "modelId",
      "requestHash",
      "promptText",
      "textParts",
      "imageInputs",
      "requestOptions",
    ].sort(),
  );
  expect(JSON.stringify(record)).not.toMatch(
    /never-copy-this|provider\.example|fallbackProfiles|timeoutMs/,
  );
});

it("bounds a stalled database record to five seconds before any provider call", async () => {
  vi.useFakeTimers();
  try {
    const record = vi.fn(() => new Promise<void>(() => {}));
    const result = expect(
      persistImageModelRequest(
        profile,
        JSON.stringify({ contents: [{ parts: [{ text: "Final prompt" }] }] }),
        record,
      ),
    ).rejects.toThrow("AI_PROMPT_RECORD_TIMEOUT");
    await vi.advanceTimersByTimeAsync(5000);
    await result;
    expect(record).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it("keeps each exact review label including numbered detail views next to its own image", () => {
  const labels = [
    "CLEAN_PLATE",
    "ARTWORK",
    "PLACEMENT_REFERENCE",
    "CURRENT_DAY",
    "CURRENT_NIGHT",
    "DAY_CANDIDATE",
    "NIGHT_CANDIDATE",
    "ELEMENT_1_DAY_DETAIL",
    "ELEMENT_12_NIGHT_DETAIL",
    "ELEMENT_12_SOURCE_ARTWORK_DETAIL",
    "PRIOR_DAY_FULL_FRAME",
    "NIGHT_SIGN_DETAIL",
    "PAIRED_DAY_REFERENCE image",
  ];
  const image = { inlineData: { mimeType: "image/png", data: "YQ==" } };
  const parts = labels.flatMap((label) => [{ text: label + ":" }, image]);
  const record = imageModelRequestRecord(
    profile,
    JSON.stringify({
      contents: [
        {
          parts: [...parts, image, { text: "TASK: not a label" }, image],
        },
      ],
    }),
  );
  expect(record.imageInputs.map((i) => i.label)).toEqual([
    ...labels,
    "IMAGE_14",
    "IMAGE_15",
  ]);
  for (const [i, label] of labels.entries()) {
    const input = record.imageInputs[i]!;
    expect(
      record.textParts.find((t) => t.index === input.index - 1)?.text,
    ).toBe(label + ":");
  }
});
