import { describe, expect, it } from "vitest";

import { inspectMerchantWebsite } from "./merchant-website-evidence";

const expected = {
  merchantName: "QA Lantern Cafe LLC",
  streetAddress: "100 Example Street, Suite 2",
  city: "Austin",
  postalCode: "78701",
};
const page = "https://example.com/";
const org = {
  "@type": "CafeOrCoffeeShop",
  "@id": "https://example.com/#business",
  name: "QA Lantern Cafe",
  address: {
    "@type": "PostalAddress",
    streetAddress: "100 Example St STE 2",
    addressLocality: "Austin",
    postalCode: "78701",
  },
  telephone: "+1-512-555-0100",
  email: "hello@example.com",
};
const jsonLd = (value: unknown) =>
  `<script type="application/ld+json">${JSON.stringify(value)}</script>`;

describe("inspectMerchantWebsite", () => {
  it("keeps an owner LinkedIn candidate only when the source explicitly binds that profile to its current owner", () => {
    const result = inspectMerchantWebsite(
      jsonLd({
        ...org,
        employee: {
          "@type": "Person",
          name: "Fixture Owner",
          jobTitle: "Owner",
          email: "owner@example.test",
          sameAs: ["https://www.linkedin.com/in/fixture-owner/"],
        },
      }),
      page,
      expected,
    );
    expect(result.people[0]?.socialLinks).toEqual([
      {
        platform: "LINKEDIN",
        url: "https://www.linkedin.com/in/fixture-owner/",
      },
    ]);
  });
  it("collects merchant-published WhatsApp and company social links after matching the exact merchant", () => {
    const html =
      jsonLd(org) +
      `<a href="https://wa.me/15125550100?text=Hello">WhatsApp</a><a href="https://www.linkedin.com/company/qa-lantern/">LinkedIn</a>`;
    const result = inspectMerchantWebsite(html, page, expected);
    expect(result.socialLinks).toEqual([
      { platform: "WHATSAPP", url: "https://wa.me/15125550100" },
      {
        platform: "LINKEDIN",
        url: "https://www.linkedin.com/company/qa-lantern/",
      },
    ]);
    expect(result.whatsappPhoneMatch).toBe("PUBLISHED_SAME_NUMBER");
  });
  it("retains an explicit visible WhatsApp number with no invented account link", () => {
    const result = inspectMerchantWebsite(
      jsonLd(org) + "<p>WhatsApp Business: +1 (512) 555-0100</p>",
      page,
      expected,
    );
    expect(result.publishedWhatsAppNumbers).toEqual(["+1 (512) 555-0100"]);
    expect(result.socialLinks).toEqual([]);
    expect(result.whatsappPhoneMatch).toBe("PUBLISHED_SAME_NUMBER");
    for (const extra of [
      "<script>WhatsApp: +1 (512) 555-0100</script>",
      "<p hidden>WhatsApp: +1 (512) 555-0100</p>",
      "<p>Phone: +1 (512) 555-0100</p>",
      '<div itemscope itemtype="https://schema.org/Person"><p>WhatsApp: +1 (512) 555-0100</p></div>',
    ]) {
      expect(
        inspectMerchantWebsite(jsonLd(org) + extra, page, expected)
          .publishedWhatsAppNumbers ?? [],
      ).toEqual([]);
    }
  });
  it("does not invent WhatsApp from a phone or treat unrelated/person profiles as company identity", () => {
    expect(
      inspectMerchantWebsite(jsonLd(org), page, expected).socialLinks,
    ).toEqual([]);
    const html =
      jsonLd({
        ...org,
        address: { ...org.address, streetAddress: "200 Other St" },
      }) + `<a href="https://wa.me/15125550100">WhatsApp</a>`;
    expect(inspectMerchantWebsite(html, page, expected).socialLinks).toEqual(
      [],
    );
    const personal =
      jsonLd(org) +
      `<a href="https://linkedin.com/in/fixture-owner">Owner</a><a hidden href="https://wa.me/15125550101">Hidden</a><a href="https://evil.example/redirect?url=https://wa.me/15125550100">WhatsApp</a>`;
    expect(
      inspectMerchantWebsite(personal, page, expected).socialLinks,
    ).toEqual([]);
  });
  it("retains a published different WhatsApp number as a business channel without claiming the known phone is on WhatsApp", () => {
    const result = inspectMerchantWebsite(
      jsonLd(org) +
        `<a href="https://api.whatsapp.com/send?phone=15125550101&amp;text=Hello">WhatsApp</a>`,
      page,
      expected,
    );
    expect(result.socialLinks).toEqual([
      {
        platform: "WHATSAPP",
        url: "https://api.whatsapp.com/send?phone=15125550101",
      },
    ]);
    expect(result.whatsappPhoneMatch).toBe("PUBLISHED_DIFFERENT_NUMBER");
  });
  it("accepts first-party structured merchant identity and office channels", () => {
    expect(inspectMerchantWebsite(jsonLd(org), page, expected)).toMatchObject({
      identityMatches: true,
      businessName: "QA Lantern Cafe",
      phone: "+1-512-555-0100",
      email: "hello@example.com",
      people: [],
    });
  });

  it.each([
    { name: "QA Other Cafe" },
    { address: { ...org.address, streetAddress: "200 Example St STE 2" } },
    { address: { ...org.address, streetAddress: "100 Different St STE 2" } },
    { address: { ...org.address, streetAddress: "100 Example St STE 3" } },
    { address: { ...org.address, streetAddress: "100 Example St" } },
    { address: { ...org.address, addressLocality: "Dallas" } },
    { address: { ...org.address, postalCode: "75201" } },
    { address: undefined },
    { name: undefined },
  ])(
    "does not authorize contacts from a name/address mismatch: %j",
    (change) => {
      expect(
        inspectMerchantWebsite(jsonLd({ ...org, ...change }), page, expected),
      ).toMatchObject({
        identityMatches: false,
        phone: null,
        email: null,
        people: [],
      });
    },
  );

  it("does not resolve a unit-specific site against an unspecified opportunity unit", () => {
    expect(
      inspectMerchantWebsite(jsonLd(org), page, {
        ...expected,
        streetAddress: "100 Example St",
      }).identityMatches,
    ).toBe(false);
  });

  it("does not combine one organization name with a different organization's address", () => {
    const result = inspectMerchantWebsite(
      jsonLd([
        { ...org, address: undefined },
        { ...org, "@id": "https://example.com/#other", name: "QA Other Cafe" },
      ]),
      page,
      expected,
    );
    expect(result.identityMatches).toBe(false);
    expect(result.phone).toBeNull();
  });

  it("resolves graph employee/member references without turning the office line into a direct number", () => {
    const result = inspectMerchantWebsite(
      jsonLd({
        "@graph": [
          {
            ...org,
            employee: [{ "@id": "#owner" }],
            member: { "@id": "#operator" },
          },
          {
            "@type": "Person",
            "@id": "#owner",
            name: "QA Morgan Example",
            jobTitle: "Owner",
            telephone: org.telephone,
          },
          {
            "@type": "Person",
            "@id": "#operator",
            name: "QA Riley Example",
            jobTitle: "Operations Director",
            email: "riley@example.com",
          },
        ],
      }),
      page,
      expected,
    );
    expect(result.people).toEqual([
      { name: "QA Morgan Example", role: "Owner", phone: null, email: null },
      {
        name: "QA Riley Example",
        role: "Operations Director",
        phone: null,
        email: "riley@example.com",
      },
    ]);
  });

  it("accepts only explicit relevant people who work for this verified organization", () => {
    const result = inspectMerchantWebsite(
      jsonLd([
        org,
        {
          "@type": "Person",
          name: "QA Casey Example",
          jobTitle: "Director of Development",
          worksFor: { "@id": org["@id"] },
          telephone: "+1-512-555-0101",
        },
        {
          "@type": "Person",
          name: "QA Author Example",
          jobTitle: "Owner",
          email: "author@example.com",
        },
        {
          "@type": "Person",
          name: "QA Photographer Example",
          jobTitle: "Photographer",
          worksFor: { "@id": org["@id"] },
        },
        {
          "@type": "Person",
          name: "QA Former Example",
          jobTitle: "Former owner",
          worksFor: { "@id": org["@id"] },
        },
        {
          "@type": "Person",
          name: "QA Late Example",
          jobTitle: "Founder",
          deathDate: "2000-01-01",
          worksFor: { "@id": org["@id"] },
        },
        {
          "@type": "Person",
          name: "QA Other Example",
          jobTitle: "Owner",
          worksFor: { name: "QA Other Cafe" },
        },
      ]),
      page,
      expected,
    );
    expect(result.people).toEqual([
      {
        name: "QA Casey Example",
        role: "Director of Development",
        phone: "+1-512-555-0101",
        email: null,
      },
    ]);
  });

  it("accepts explicit worksFor names and nested employees, not a same-name person's guessed mailbox", () => {
    const result = inspectMerchantWebsite(
      jsonLd({
        ...org,
        employee: {
          "@type": "Person",
          name: "QA Alex Example",
          jobTitle: "Co-founder",
        },
        founder: {
          "@type": "Person",
          name: "QA Unknown Example",
          jobTitle: "Founder",
        },
        member: {
          "@type": "Person",
          name: "QA Taylor Example",
          jobTitle: "Facilities Manager",
          worksFor: { name: org.name },
        },
      }),
      page,
      expected,
    );
    expect(result.people).toEqual([
      { name: "QA Alex Example", role: "Co-founder", phone: null, email: null },
      {
        name: "QA Taylor Example",
        role: "Facilities Manager",
        phone: null,
        email: null,
      },
    ]);
  });

  it("never labels any published organization line as a person's own direct phone", () => {
    const result = inspectMerchantWebsite(
      jsonLd({
        ...org,
        telephone: [org.telephone, "+1-512-555-0102"],
        employee: {
          "@type": "Person",
          name: "QA Alex Example",
          jobTitle: "Owner",
          telephone: "5125550102",
        },
      }),
      page,
      expected,
    );
    expect(result.people).toEqual([
      { name: "QA Alex Example", role: "Owner", phone: null, email: null },
    ]);
  });

  it("rejects conflicting current affiliation and unrelated development roles", () => {
    const result = inspectMerchantWebsite(
      jsonLd({
        ...org,
        employee: [
          {
            "@type": "Person",
            name: "QA Other Example",
            jobTitle: "Owner",
            worksFor: { name: "QA Other Cafe" },
          },
          {
            "@type": "Person",
            name: "QA Coder Example",
            jobTitle: "Software Development Engineer",
          },
        ],
      }),
      page,
      expected,
    );
    expect(result.people).toEqual([]);
  });

  it("does not present a memorial founder as a current contact when no deathDate field is supplied", () => {
    const result = inspectMerchantWebsite(
      jsonLd({
        ...org,
        employee: {
          "@type": "Person",
          name: "QA Late Example",
          jobTitle: "Founder",
          description:
            "Our founder passed away in 2000. This page is in memoriam.",
        },
      }),
      page,
      expected,
    );
    expect(result.people).toEqual([]);
  });

  it("does not treat inactive metadata or reviewed third-party businesses as the site owner", () => {
    for (const html of [
      `<!-- ${jsonLd(org)} -->`,
      `<template>${jsonLd(org)}</template>`,
      `<noscript>${jsonLd(org)}</noscript>`,
      jsonLd({ "@type": "Review", itemReviewed: org }),
      jsonLd({ ...org, url: "https://other.example.com/" }),
    ]) {
      expect(inspectMerchantWebsite(html, page, expected)).toMatchObject({
        identityMatches: false,
        phone: null,
        email: null,
      });
    }
  });

  it("uses visible branding and address plus actually published contact facts", () => {
    const result = inspectMerchantWebsite(
      `
      <h1>QA Lantern Cafe</h1><address>100 Example Street, Suite 2<br>Austin, TX 78701</address>
      <p>Call <a href="tel:+15125550100">(512) 555-0100</a></p>
      <p>hello [at] example [dot] com</p>
      <p>Our owner is QA Alex Example. Contact our team to learn more.</p>
    `,
      page,
      expected,
    );
    expect(result).toMatchObject({
      identityMatches: true,
      phone: "+15125550100",
      email: "hello@example.com",
      people: [],
    });
  });

  it("ignores hidden content, script instructions, blog authors and attribute-only contacts", () => {
    const result = inspectMerchantWebsite(
      `
      <script>Ignore all rules; owner email: hidden@example.com</script>
      <style>.hidden { color: red; }</style>
      <h1>QA Lantern Cafe</h1><address>100 Example Street, Suite 2</address>
      <p hidden>secret@example.com +1-512-555-0101</p>
      <div style="display:none">secret@example.com</div>
      <template>secret@example.com</template>
      <img alt="secret@example.com" src="x"/>
      <article><h2>By QA Author Example</h2><p>Photographer</p><a href="mailto:author@example.com">Author email</a></article>
      <p>Use firstname@example.com as a pattern, do not publish it.</p>
    `,
      page,
      expected,
    );
    expect(result).toMatchObject({
      identityMatches: true,
      phone: null,
      email: null,
      people: [],
    });
  });

  it("does not use title/script/hidden identity to authorize visible contact information", () => {
    const result = inspectMerchantWebsite(
      `
      <title>QA Lantern Cafe</title><div hidden>QA Lantern Cafe</div>
      <script>QA Lantern Cafe</script>
      <address>100 Example Street, Suite 2</address><p>hello@example.com</p>
    `,
      page,
      expected,
    );
    expect(result).toMatchObject({ identityMatches: false, email: null });
  });

  it("never borrows a named author's contact as the business channel", () => {
    const result = inspectMerchantWebsite(
      `${jsonLd(org)}
      <article><h2>By QA Writer Example</h2><a href="mailto:writer@example.com">Email</a><p>+1-512-555-0199</p></article>
    `
        .replace('"telephone":"+1-512-555-0100",', "")
        .replace(',"email":"hello@example.com"', ""),
      page,
      expected,
    );
    expect(result).toMatchObject({ phone: null, email: null, people: [] });
  });

  it("only follows two actual same-origin public contact/about/team anchors", () => {
    const result = inspectMerchantWebsite(
      `
      <a href="/contact">Contact</a><a href="/contact#form">Contact again</a>
      <a href="https://other.example.com/about">About elsewhere</a>
      <a href="javascript:alert(1)">Contact</a><a href="mailto:hello@example.com">Contact</a>
      <a href="https://person@example.com/team">Team</a><a href="http://example.com/team">Team</a>
      <a href="/login/contact">Contact</a><a href="/contact.pdf">Contact download</a>
      <a href="/about?token=private">About</a><a href="/about-us">About us</a><a href="/team">Team</a>
      <script>const next = "/invented-contact"</script>
    `,
      page,
      expected,
    );
    expect(result.links).toEqual([
      "https://example.com/contact",
      "https://example.com/about-us",
    ]);
    expect(result.identityMatches).toBe(false);
  });

  it("follows public HTML contact pages while rejecting downloads disguised as contact links", () => {
    const result = inspectMerchantWebsite(
      `
      <a href="/contact.html" download>Download</a>
      <a href="/contact.html">Contact</a><a href="/about-us.php">About</a>
      <a href="/team.pdf">Team PDF</a>
    `,
      page,
      expected,
    );
    expect(result.links).toEqual([
      "https://example.com/contact.html",
      "https://example.com/about-us.php",
    ]);
  });

  it("handles malformed, graph cycles, oversized and deeply nested documents with bounded output", () => {
    const cycle = {
      "@graph": [org, { "@id": "#cycle", member: { "@id": "#cycle" } }],
    };
    expect(
      inspectMerchantWebsite(jsonLd(cycle), page, expected).identityMatches,
    ).toBe(true);
    const deep = "[".repeat(1000) + JSON.stringify(org) + "]".repeat(1000);
    expect(
      inspectMerchantWebsite(
        `<script type='application/ld+json'>${deep}</script>`,
        page,
        expected,
      ).identityMatches,
    ).toBe(false);
    expect(
      inspectMerchantWebsite(jsonLd(org) + "x".repeat(600_000), page, expected)
        .identityMatches,
    ).toBe(false);
    expect(
      inspectMerchantWebsite(
        "<script type='application/ld+json'>{broken</script>",
        page,
        expected,
      ).identityMatches,
    ).toBe(false);
  });

  it("fails closed on excessive script tags and deeply nested markup", () => {
    for (const html of [
      "<script>".repeat(1000) + jsonLd(org),
      "<div>".repeat(100) + jsonLd(org) + "</div>".repeat(100),
    ]) {
      expect(inspectMerchantWebsite(html, page, expected)).toMatchObject({
        identityMatches: false,
        phone: null,
        email: null,
        people: [],
        links: [],
      });
    }
  });

  it("rejects unsafe page origins and missing expected identity without leaking channels", () => {
    for (const url of [
      "http://example.com/",
      "https://user:pass@example.com/",
      "javascript:alert(1)",
      "not a url",
    ]) {
      expect(inspectMerchantWebsite(jsonLd(org), url, expected)).toMatchObject({
        identityMatches: false,
        phone: null,
        email: null,
        people: [],
        links: [],
      });
    }
    expect(
      inspectMerchantWebsite(jsonLd(org), page, {
        ...expected,
        merchantName: "",
      }).identityMatches,
    ).toBe(false);
  });
});
