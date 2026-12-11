import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookies: vi.fn() }));

vi.mock("next/headers", () => ({ cookies: mocks.cookies }));

import { GET } from "./route";

describe("Free trial entry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.cookies.mockResolvedValue({ getAll: () => [] });
  });

  it("sends a signed-out visitor to login and back to Home", async () => {
    const response = await GET(new NextRequest("https://signflow.cn/free-trial"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://signflow.cn/login?next=%2Fdashboard",
    );
  });

  it("sends a signed-in visitor straight to Home", async () => {
    mocks.cookies.mockResolvedValue({
      getAll: () => [
        { name: "sb-project-auth-token", value: "session" },
      ],
    });

    const response = await GET(new NextRequest("https://signflow.cn/free-trial"));

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://signflow.cn/dashboard");
  });
});
