// Read a privately captured actual RPC response through the production mapper,
// Contacts component and CSV formatter. Print counts only; retain no HTML/CSV.
// This is not a browser OAuth/session test or a CSS/layout test.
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
  const React = appRequire("react");
  const { renderToStaticMarkup } = appRequire("react-dom/server");
  const envelope = JSON.parse(
    fs.readFileSync(
      process.argv[2] ??
        "private/discovery-contact-review-20261205/continuation-20261206/member-projection-envelope.local.json",
      "utf8",
    ),
  ).rows[0].envelope;
  const records = projectDiscoveryArchive(envelope, {
    organizationId: envelope.items[0].organizationId,
    regionKey: envelope.regionKey,
    asOf: new Date().toISOString(),
  });
  const contacts = readOpportunityContacts(records);
  if (records.length !== 2 || contacts.length !== 1) throw Error("DROPPED");
  const {
    opportunityProjectFields,
  } = require("../../apps/web/app/projects/new/opportunity-project-fields.ts");
  const {
    projectDetailsUpdateInput,
  } = require("../../apps/web/app/projects/[projectId]/project-details-model.ts");
  const opportunity = records.find(
    (row) => row.id === contacts[0].opportunityId,
  );
  const draft = opportunityProjectFields(opportunity);
  if (
    draft.contacts.length !== 1 ||
    draft.contacts[0].name !== contacts[0].name ||
    draft.contacts[0].phone !== contacts[0].phone ||
    draft.clientName !== opportunity.businessName ||
    draft.latitude !== opportunity.latitude ||
    draft.longitude !== opportunity.longitude ||
    !draft.notes.includes(opportunity.discovery.renovationEvidence.url)
  )
    throw Error("PROJECT_PREFILL_DROPPED");
  const capability = projectDetailsUpdateInput(draft, 1);
  if (
    capability.contacts.length !== 1 ||
    capability.contacts[0].phone !== contacts[0].phone ||
    capability.clientName !== opportunity.businessName
  )
    throw Error("PROJECT_COMMAND_PREFILL_DROPPED");
  const contact = contacts[0];
  if (
    contact.verification?.ruleVersion !== "contact-multisource-v2" ||
    contact.purchasingAuthority !== "UNCONFIRMED"
  )
    throw Error("METADATA_DROPPED");
  const csv = contactsToCsv(contacts);
  if (
    csv.split("\r\n").length !== 2 ||
    !csv.includes(contact.phone) ||
    !csv.includes("UNCONFIRMED")
  )
    throw Error("CSV_FAILED");
  const html = renderToStaticMarkup(
    React.createElement(ContactsPanel, {
      contacts,
      opportunities: records,
      selectedIds: new Set(),
      onSelectionChange() {},
      onOpenOpportunity() {},
      loading: false,
    }),
  );
  if (
    !html.includes("Identity &amp; contact cross-checked") ||
    !html.includes(contact.phone) ||
    !html.includes(contact.name)
  )
    throw Error("TABLE_FAILED");
  const result = {
    state: "PASS",
    checkedAt: new Date().toISOString(),
    actualDatabaseEnvelope: true,
    actualProductionProjection: true,
    opportunities: records.length,
    contacts: contacts.length,
    contactMetadataPreserved: true,
    contactTableTextPresent: true,
    csvRows: 1,
    retainedHtmlOrCsvFiles: 0,
    browserOAuthJourney: false,
    projectFormPrefill: true,
    projectCommandContactPreserved: true,
  };
  fs.writeFileSync(
    ".scratch/us-source-registry-20261206/member-projection-live.json",
    JSON.stringify(result, null, 2),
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
