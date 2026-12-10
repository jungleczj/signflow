import { describe, expect, it } from "vitest";
const TEST_SURVEYOR_ID = "058f801f-9fb7-43c8-ae7f-e9eef2902afb";

import {
  parseUsProjectAddress,
  projectDetailsDraftFromWorkspace,
  projectDetailsUpdateInput,
  validateProjectDetailsDraft,
  type ProjectDetailsDraft,
} from "./project-details-model";

const validDraft: ProjectDetailsDraft = {
  clientName: "Northstar Dental Group",
  address: "1840 Riverside Drive, Austin, TX, 78741",
  latitude: 30.2412,
  longitude: -97.7255,
  contacts: [{
    key: "contact-7",
    id: "7",
    name: "Jordan Lee",
    email: "jordan@example.test",
    phone: "(512) 555-0100",
  }],
  surveyorUserIds: [TEST_SURVEYOR_ID],
  notes: "Replace the monument face.",
};

describe("parseUsProjectAddress", () => {
  it.each([
    [
      "1840 Riverside Drive, Austin, TX, 78741",
      {
        addressLine1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postalCode: "78741",
        countryCode: "US",
      },
    ],
    [
      "2200 Congress Avenue, Austin, TX 78701",
      {
        addressLine1: "2200 Congress Avenue",
        city: "Austin",
        region: "TX",
        postalCode: "78701",
        countryCode: "US",
      },
    ],
    [
      "501 Main Street, Suite 400, Dallas, tx 75201-1234",
      {
        addressLine1: "501 Main Street, Suite 400",
        city: "Dallas",
        region: "TX",
        postalCode: "75201-1234",
        countryCode: "US",
      },
    ],
  ] as const)("parses %s without inventing fields", (value, expected) => {
    expect(parseUsProjectAddress(value)).toEqual(expected);
  });

  it.each([
    "",
    "Austin",
    "CR3R+5M7, Quepos, Costa Rica",
    "1840 Riverside Drive, Austin, Texas",
    "1840 Riverside Drive, Austin, TX",
  ])("rejects incomplete or non-US input %s", (value) => {
    expect(parseUsProjectAddress(value)).toBeNull();
  });
});

describe("Project Details draft", () => {
  it("maps persisted contact IDs, phones, and roster Surveyors", () => {
    expect(projectDetailsDraftFromWorkspace({
      clientName: "Northstar Dental Group",
      address: "1840 Riverside Drive, Austin, TX, 78741",
      notes: "Replace the monument face.",
      location: {
        addressLine1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postalCode: "78741",
        countryCode: "US",
        latitude: 30.2412,
        longitude: -97.7255,
      },
      contacts: [{
        id: "7",
        name: "Jordan Lee",
        role: "PRIMARY",
        email: "jordan@example.test",
        phone: "(512) 555-0100",
      }],
      surveyors: [{
        id: "12",
        kind: "MEMBER",
        rosterId: null,
        userId: TEST_SURVEYOR_ID,
        email: "field@example.test",
        assignedAt: "2026-09-20T00:00:00.000Z",
      }],
    })).toEqual(validDraft);
  });

  it("reports required, address, email, coordinate, and duplicate Surveyor errors", () => {
    expect(validateProjectDetailsDraft({
      ...validDraft,
      clientName: " ",
      address: "Austin",
      latitude: 30,
      longitude: null,
      contacts: [{ ...validDraft.contacts[0], email: "not-an-email" }],
      surveyorUserIds: [TEST_SURVEYOR_ID, TEST_SURVEYOR_ID],
    })).toEqual({
      clientName: "Client Name is required.",
      address: "Enter a complete US address.",
      coordinates: "Location coordinates must be saved together.",
      contacts: "Enter a valid contact email.",
      surveyors: "Each Surveyor can be assigned once.",
    });
  });

  it("builds one Primary contact and Additional contacts from a valid draft", () => {
    const input = projectDetailsUpdateInput({
      ...validDraft,
      contacts: [
        validDraft.contacts[0],
        {
          key: "new-contact",
          id: null,
          name: "Morgan Chen",
          email: "",
          phone: "512-555-0188",
        },
      ],
    }, 3);

    expect(input).toEqual({
      expectedVersion: 3,
      clientName: "Northstar Dental Group",
      site: {
        addressLine1: "1840 Riverside Drive",
        city: "Austin",
        region: "TX",
        postalCode: "78741",
        countryCode: "US",
        latitude: 30.2412,
        longitude: -97.7255,
      },
      contacts: [
        {
          id: "7",
          name: "Jordan Lee",
          email: "jordan@example.test",
          phone: "(512) 555-0100",
          role: "PRIMARY",
        },
        {
          id: null,
          name: "Morgan Chen",
          email: null,
          phone: "512-555-0188",
          role: "ADDITIONAL",
        },
      ],
      surveyorUserIds: [TEST_SURVEYOR_ID],
      notes: "Replace the monument face.",
    });
  });
});
