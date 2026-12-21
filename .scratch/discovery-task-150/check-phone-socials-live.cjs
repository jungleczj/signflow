// Actual archived merchant HTML -> production website inspector. No network,
// account enumeration or outreach; contact/profile values never printed.
const fs = require("node:fs");
const ts = require("typescript");
for (const extension of [".ts", ".tsx"])
  require.extensions[extension] = (module, file) =>
    module._compile(
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    );
try {
  const {
    inspectMerchantWebsite,
  } = require("../../apps/web/src/lib/opportunities/merchant-website-evidence.ts");
  const envelope = JSON.parse(
    fs.readFileSync(
      "private/discovery-contact-review-20261205/member-project-prefill-20261206.local.json",
      "utf8",
    ),
  ).rows[0].envelope;
  const item = envelope.items.find((row) => row.id === "2");
  const rawPath =
    "private/discovery-contact-review-20261205/recheck-20261206/first_party_business.response";
  const raw = fs.readFileSync(rawPath);
  const result = inspectMerchantWebsite(
    raw.toString("utf8"),
    item.facts.websiteUrl,
    {
      merchantName: item.businessName,
      streetAddress: item.address,
      city: item.facts.city,
      postalCode: item.facts.postalCode,
    },
  );
  const channels = {};
  for (const link of result.socialLinks ?? [])
    channels[link.platform] = (channels[link.platform] ?? 0) + 1;
  const report = {
    label: "OBSERVED",
    checkedAt: new Date().toISOString(),
    sourceUrl: item.facts.websiteUrl,
    rawHash:
      "sha256:" +
      require("node:crypto").createHash("sha256").update(raw).digest("hex"),
    sourceIdentityMatched: result.identityMatches,
    publishedChannelCounts: channels,
    whatsapp: result.identityMatches
      ? result.whatsappPhoneMatch
      : "SOURCE_IDENTITY_NEEDS_REVIEW",
    linkedin: !result.identityMatches
      ? "NOT_ASSESSED"
      : channels.LINKEDIN
        ? "SOURCE_PUBLISHED_COMPANY_LINK"
        : "NOT_PUBLISHED_IN_CHECKED_SOURCE",
    personalLinkedinCandidates: result.people.filter((person) =>
      person.socialLinks?.some((link) => link.platform === "LINKEDIN"),
    ).length,
    phoneAccountExistence: "NOT_PROBED",
    accountReachability: "UNKNOWN",
    buyerAuthority: "UNKNOWN",
    contactsPublishedByThisCheck: 0,
    scope:
      "Current saved first-party homepage only; absence is not proof the platform account does not exist.",
  };
  fs.writeFileSync(
    ".scratch/discovery-task-150/muse-phone-social-check.json",
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report));
} catch {
  console.error(
    JSON.stringify({ state: "FAILED", error: "SOCIAL_SOURCE_CONTRACT_FAILED" }),
  );
  process.exitCode = 1;
}
