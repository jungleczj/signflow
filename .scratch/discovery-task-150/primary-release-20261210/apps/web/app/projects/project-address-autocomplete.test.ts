import { describe, expect, it } from "vitest";

import {
  ADDRESS_LOOKUP_STATE_MESSAGES,
  addressLookupFailureState,
} from "./project-address-autocomplete";
import { ProjectAddressClientError } from "../../src/lib/projects/project-address-client";

describe("project address autocomplete failure states", () => {
  it("shows a readable rate-limit message instead of asking a public visitor to sign in", () => {
    const state = addressLookupFailureState(
      new ProjectAddressClientError("ADDRESS_REQUEST_RATE_LIMITED", 429, "trace-address"),
    );

    expect(state).toBe("RATE_LIMITED");
    expect(ADDRESS_LOOKUP_STATE_MESSAGES[state]).toMatch(/wait a moment and try again/i);
    expect(ADDRESS_LOOKUP_STATE_MESSAGES[state]).not.toMatch(/sign in/i);
  });

  it("keeps the existing states for auth, configuration, quota and generic failures", () => {
    expect(addressLookupFailureState(new ProjectAddressClientError("AUTHENTICATION_REQUIRED", 401, null))).toBe("AUTH_REQUIRED");
    expect(addressLookupFailureState(new ProjectAddressClientError("PROJECT_ADDRESS_ACCESS_DENIED", 403, null))).toBe("WORKSPACE_REQUIRED");
    expect(addressLookupFailureState(new ProjectAddressClientError("ADDRESS_AUTOCOMPLETE_PROVIDER_NOT_CONFIGURED", 503, null))).toBe("CONFIGURATION");
    expect(addressLookupFailureState(new ProjectAddressClientError("ADDRESS_AUTOCOMPLETE_QUOTA_EXCEEDED", 503, null))).toBe("QUOTA");
    expect(addressLookupFailureState(new ProjectAddressClientError("ADDRESS_AUTOCOMPLETE_UNAVAILABLE", 503, null))).toBe("UNAVAILABLE");
    expect(addressLookupFailureState(new Error("offline"))).toBe("ERROR");
  });
});
