// Actual member DTOs through production code. No saved HTML/CSV or PII output.
const fs = require("node:fs");
const { createRequire } = require("node:module");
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
require.extensions[".css"] = (module) => {
  module.exports = new Proxy({}, { get: (_target, key) => String(key) });
};
try {
  const appRequire = createRequire(process.cwd() + "/apps/web/package.json");
  const {
    projectDiscoveryArchive,
  } = require("../../apps/web/src/lib/opportunities/discovery-archive-model.ts");
  const {
    readOpportunityContacts,
  } = require("../../apps/web/src/lib/opportunities/contact-read-model.ts");
  const {
    contactsToCsv,
  } = require("../../apps/web/app/opportunities/opportunity-export.ts");
  const {
    ContactsPanel,
  } = require("../../apps/web/app/opportunities/contacts-panel.tsx");
  const {
    opportunityProjectFields,
  } = require("../../apps/web/app/projects/new/opportunity-project-fields.ts");
  const {
    projectDetailsUpdateInput,
  } = require("../../apps/web/app/projects/[projectId]/project-details-model.ts");
  const envelopes = JSON.parse(
    fs.readFileSync(
      "private/discovery-contact-review-20261205/member-two-regions-20261206.local.json",
      "utf8",
    ),
  ).rows[0].envelopes;
  const records = envelopes.flatMap((envelope) =>
    projectDiscoveryArchive(envelope, {
      organizationId: envelope.items[0].organizationId,
      regionKey: envelope.regionKey,
      asOf: new Date().toISOString(),
    }),
  );
  const contacts = readOpportunityContacts(records);
  if (records.length !== 5 || contacts.length !== 2)
    throw Error("PROJECTION_DROPPED");
  const business = contacts.find(
    (contact) => contact.contactKind === "BUSINESS_CHANNEL",
  );
  const person = contacts.find((contact) => contact.contactKind === "PERSON");
  if (
    !business ||
    !person ||
    business.name !== null ||
    !business.phone ||
    business.provenance.sourceKey !== "archive.catalog_source" ||
    !business.provenance.archiveSource?.firstParty ||
    business.verification?.score !== 90 ||
    contacts.some((contact) => contact.purchasingAuthority !== "UNCONFIRMED")
  )
    throw Error("BUSINESS_CHANNEL_OR_METADATA_DROPPED");
  const csv = contactsToCsv(contacts);
  if (
    csv.split("\r\n").length !== 3 ||
    contacts.some((contact) => !csv.includes(contact.phone))
  )
    throw Error("CSV_DROPPED");
  for (const contact of contacts) {
    const source = records.find(
      (record) => record.id === contact.opportunityId,
    );
    const draft = opportunityProjectFields(source);
    const command = projectDetailsUpdateInput(draft, 1);
    if (
      draft.contacts.length !== 1 ||
      draft.contacts[0].phone !== contact.phone ||
      command.contacts[0].phone !== contact.phone ||
      !draft.notes.includes(contact.provenance.url)
    )
      throw Error("PROJECT_PREFILL_DROPPED");
    if (
      contact.contactKind === "BUSINESS_CHANNEL" &&
      (!draft.contacts[0].name.endsWith("(business contact)") ||
        !draft.notes.includes("purchasing authority unconfirmed"))
    )
      throw Error("BUSINESS_CHANNEL_INVENTED_PERSON");
  }
  const html = appRequire("react-dom/server").renderToStaticMarkup(
    appRequire("react").createElement(ContactsPanel, {
      contacts,
      opportunities: records,
      selectedIds: new Set(),
      onSelectionChange() {},
      onOpenOpportunity() {},
      loading: false,
    }),
  );
  if (
    contacts.some((contact) => !html.includes(contact.phone)) ||
    !html.includes("Identity &amp; contact cross-checked")
  )
    throw Error("TABLE_DROPPED");
  const result = {
    state: "PASS",
    checkedAt: new Date().toISOString(),
    actualDatabaseEnvelopes: 2,
    actualProductionProjection: true,
    opportunities: records.length,
    contacts: contacts.length,
    personContacts: 1,
    businessChannels: 1,
    dynamicSourceMetadataRetained: true,
    csvRows: 2,
    contactTableTextPresent: true,
    projectPrefillAndCommandContactsPreserved: true,
    buyerAuthorityUnconfirmed: true,
    retainedHtmlOrCsvFiles: 0,
    browserOAuthJourney: false,
    actualProjectWrites: 0,
  };
  fs.writeFileSync(
    ".scratch/discovery-task-150/music-city-member-projection-live.json",
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result));
} catch (error) {
  console.error(
    JSON.stringify({
      state: "FAILED",
      errorType:
        error.code ||
        String(error.message)
          .replace(/[^A-Z_]/g, "")
          .slice(0, 80),
    }),
  );
  process.exitCode = 1;
}
