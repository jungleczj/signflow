import { describe, expect, it } from "vitest";

import { createProjectAddressRateLimiter } from "./project-address-rate-limit";

describe("project address rate limiter", () => {
  it("allows a burst within the window and rejects the next request with retry-after", () => {
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 2,
      windowMs: 10_000,
      maxConcurrent: 10,
    });

    expect(limiter.consume("token-a|ip-a", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("token-a|ip-a", 2_000)).toEqual({ allowed: true });
    expect(limiter.consume("token-a|ip-a", 3_000)).toEqual({
      allowed: false,
      retryAfterSeconds: 8,
      reason: "RATE_LIMITED",
    });
  });

  it("forgets timestamps once the window has elapsed", () => {
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 1,
      windowMs: 5_000,
      maxConcurrent: 10,
    });

    expect(limiter.consume("token-a", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("token-a", 5_000).allowed).toBe(false);
    expect(limiter.consume("token-a", 6_001)).toEqual({ allowed: true });
  });

  it("keeps independent budgets for different session tokens", () => {
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 1,
      windowMs: 10_000,
      maxConcurrent: 10,
    });

    expect(limiter.consume("token-a", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("token-b", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("token-a", 1_001).allowed).toBe(false);
  });

  it("caps concurrent requests and frees a slot on release", () => {
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 20,
      windowMs: 10_000,
      maxConcurrent: 2,
    });

    expect(limiter.consume("token-a", 1_000)).toEqual({ allowed: true });
    expect(limiter.consume("token-a", 1_001)).toEqual({ allowed: true });
    expect(limiter.consume("token-a", 1_002)).toEqual({
      allowed: false,
      retryAfterSeconds: 1,
      reason: "TOO_MANY_IN_FLIGHT",
    });

    limiter.release("token-a");
    expect(limiter.consume("token-a", 1_003)).toEqual({ allowed: true });
    expect(limiter.consume("token-a", 1_004).allowed).toBe(false);
  });

  it("does not hand out extra slots when release is called more than consume", () => {
    const limiter = createProjectAddressRateLimiter({
      maxRequests: 20,
      windowMs: 10_000,
      maxConcurrent: 1,
    });

    expect(limiter.consume("token-a", 1_000)).toEqual({ allowed: true });
    limiter.release("token-a");
    limiter.release("token-a");
    expect(limiter.consume("token-a", 1_001).allowed).toBe(true);
    expect(limiter.consume("token-a", 1_002).allowed).toBe(false);
  });
});
