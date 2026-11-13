import { expect, it, vi } from "vitest";
import {
  persistPreparedTextArtwork,
  textGenerationError,
} from "./mockup-text-client";
import { prepareMockupTextComposition } from "./mockup-text-prepare";
import type { MockupTextLineInput } from "@signflow/vertical-signage";
const line: MockupTextLineInput = {
  id: "one",
  text: "OAK",
  signType: "Channel Letters",
  fontFamily: "Inter",
  fontWeight: 400,
  outline: 0,
  spacing: 0,
  lighting: "Halo",
  mount: "Flush Mount",
  material: "Acrylic",
  faceColor: "#448822",
  returnColor: "#111111",
  ledColor: "#FFFFFF",
  placement: {
    centerX: 0.5,
    centerY: 0.3,
    widthRatio: 0.4,
    rotationDegrees: 0,
  },
};
it("requires confirmation of the saved generation before append, and preserves upload identity across retry", async () => {
  const p = await prepareMockupTextComposition({
    photoWidth: 1000,
    photoHeight: 600,
    textLines: [line],
    artworkElements: [],
  });
  const upload = vi.fn(
    async (_file: File, _expected: string | null, _key: string) => "95",
  );
  const confirm = vi.fn(async () => false);
  const d = {
    current: () => true,
    existingArtworkId: () => null,
    inspect: async () => ({ generationId: "44", inProgress: false }),
    confirm,
    upload,
  };
  expect(await persistPreparedTextArtwork(p, d)).toBeNull();
  expect(upload).not.toHaveBeenCalled();
  confirm.mockResolvedValue(true);
  expect(await persistPreparedTextArtwork(p, d)).toBe("95");
  expect(upload.mock.calls[0]?.[1]).toBe("44");
  const first = upload.mock.calls[0];
  await persistPreparedTextArtwork(p, d);
  expect(upload.mock.calls[1]?.[2]).toBe(first?.[2]);
});
it("blocks a switched photo or running generation before any asset upload", async () => {
  const p = await prepareMockupTextComposition({
    photoWidth: 1000,
    photoHeight: 600,
    textLines: [line],
    artworkElements: [],
  });
  const upload = vi.fn(
    async (_file: File, _expected: string | null, _key: string) => "95",
  );
  await expect(
    persistPreparedTextArtwork(p, {
      current: () => false,
      existingArtworkId: () => null,
      inspect: async () => ({ generationId: null, inProgress: false }),
      confirm: async () => true,
      upload,
    }),
  ).rejects.toThrow("MOCKUP_TEXT_PHOTO_CHANGED");
  await expect(
    persistPreparedTextArtwork(p, {
      current: () => true,
      existingArtworkId: () => null,
      inspect: async () => ({ generationId: null, inProgress: true }),
      confirm: async () => true,
      upload,
    }),
  ).rejects.toThrow("MOCKUP_JOB_ALREADY_RUNNING");
  expect(upload).not.toHaveBeenCalled();
});
it("reuses the same active composite without another upload or archival", async () => {
  const p = await prepareMockupTextComposition({
    photoWidth: 1000,
    photoHeight: 600,
    textLines: [line],
    artworkElements: [],
  });
  const upload = vi.fn(
    async (_file: File, _expected: string | null, _key: string) => "95",
  );
  const inspect = vi.fn();
  expect(
    await persistPreparedTextArtwork(p, {
      current: () => true,
      existingArtworkId: () => "95",
      inspect,
      confirm: async () => true,
      upload,
    }),
  ).toBe("95");
  expect(inspect).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(
    textGenerationError(new Error("MOCKUP_TEXT_FONT_UNAVAILABLE")),
  ).toContain("Inter Regular");
});
