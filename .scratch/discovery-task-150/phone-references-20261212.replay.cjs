// Offline source replay. In-memory TypeScript load; no app/server/DB/network.
const fs = require("fs");
const path = require("path");
const Module = require("module");
const ts = require("typescript");
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (!fs.existsSync(file)) file += ".ts";
  if (cache.has(file)) return cache.get(file).exports;
  const mod = new Module(file, module);
  cache.set(file, mod);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod.require = (specifier) => {
    if (specifier === "@signflow/opportunity-core/scoring")
      return load("packages/opportunity-core/src/scoring.ts");
    if (specifier.startsWith("."))
      return load(path.resolve(path.dirname(file), specifier));
    return require(specifier);
  };
  const js = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  mod._compile(js, file);
  return mod.exports;
}
const assert = require("node:assert/strict");
const { projectDiscoveryArchive } = load(
  "apps/web/src/lib/opportunities/discovery-archive-model.ts",
);
const { readDiscoveryContacts, readOpportunityContacts } = load(
  "apps/web/src/lib/opportunities/contact-read-model.ts",
);
const { contactsToCsv, opportunitiesToCsv } = load(
  "apps/web/app/opportunities/opportunity-export.ts",
);
const { opportunityProjectFields } = load(
  "apps/web/app/projects/new/opportunity-project-fields.ts",
);
const root = path.resolve(process.argv[2]);
assert(root.startsWith(path.resolve("private") + "/"));
const read = (file) =>
  JSON.parse(fs.readFileSync(path.join(root, file), "utf8")).rows;
const snapshots = read("contacts-rank-directory.private.json");
const overlay = read("phone-ui.private.json");
const asOf = new Date(overlay[0].inspected).toISOString();
const org = "AGGREGATE_TEST";
const records = snapshots.flatMap(({ snapshot, region }) => {
  for (const row of snapshot.items) {
    assert(!row.contacts.length && !row.phoneReferences);
    const extra = overlay.find(
      (x) => x.region === region && x.id === String(row.id),
    );
    row.organizationId = org;
    row.phoneReferences = extra?.refs ?? [];
    row.contacts = extra?.regular ?? [];
  }
  return projectDiscoveryArchive(snapshot, {
    organizationId: org,
    regionKey: region,
    asOf,
  });
});
const all = readDiscoveryContacts(records),
  references = all.filter((c) => c.referenceOnly);
assert.equal(records.length, 38);
assert.equal(overlay.length, 9);
assert.equal(readOpportunityContacts(records).length, 2);
assert.equal(references.length, 7);
assert.equal(references.filter((c) => c.role === "APPLICANT").length, 6);
assert.equal(references.filter((c) => c.role === "CONTRACTOR").length, 1);
assert.equal(all.length, 9);
assert(all.every((c) => /^512-555-01\d\d$/.test(c.phone) && !c.email));
for (const c of references) {
  const item = records.find((r) => r.id === c.opportunityId);
  assert(!JSON.stringify(opportunityProjectFields(item)).includes(c.phone));
  assert(contactsToCsv(all).includes(c.phone));
  assert(opportunitiesToCsv(records).includes(c.phone));
}
console.log(
  JSON.stringify({
    records: records.length,
    ordinary: all.length - references.length,
    referenceOnly: references.length,
    projection: "redacted 30-day research replay, no org suppressions",
    projectReferences: 0,
  }),
);
const target = path.join(root, "phone-replay.private.json");
fs.writeFileSync(target, JSON.stringify(records), { flag: "wx", mode: 0o600 });
