import { afterEach, expect, it, vi } from "vitest";
import { chromium } from "playwright";
import { renderProposalPrintPdf } from "./server-print";

vi.mock("server-only", () => ({}));
vi.mock("node:os", () => ({ platform: () => "linux", arch: () => "x64" }));
vi.mock("@sparticuz/chromium", () => ({
  default: { executablePath: async () => "/tmp/chromium" },
}));
vi.mock("playwright", () => ({
  chromium: { launch: vi.fn().mockRejectedValue(new Error("stop at launch")) },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it("launches the bundled browser on Vercel without a Playwright cache", async () => {
  vi.stubEnv("VERCEL", "1");
  await expect(
    renderProposalPrintPdf("<html></html>", "https://proposal.example"),
  ).rejects.toThrow("stop at launch");
  expect(chromium.launch).toHaveBeenCalledWith(
    expect.objectContaining({ executablePath: "/tmp/chromium" }),
  );
});

it("preserves the local Playwright installation outside Vercel", async () => {
  vi.stubEnv("VERCEL", undefined);
  await expect(
    renderProposalPrintPdf("<html></html>", "https://proposal.example"),
  ).rejects.toThrow("stop at launch");
  expect(
    vi.mocked(chromium.launch).mock.calls[0]?.[0]?.executablePath,
  ).toBeUndefined();
});
