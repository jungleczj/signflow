// Offline source replay. In-memory TypeScript load; no app/server/DB/network.
const fs = require("fs");
const path = require("path");
const Module = require("module");
const ts = require("typescript");
const prefix = ".scratch/discovery-task-150/fargo-newc-projection-20261209";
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
const { projectDiscoveryArchive } = load(
  "apps/web/src/lib/opportunities/discovery-archive-model.ts",
);
const input = JSON.parse(fs.readFileSync(`${prefix}.replay-input.json`, "utf8"));
const result = projectDiscoveryArchive(input.archive, input.scope);
if (
  result.length !== 1 ||
  result[0].signal !== "New building" ||
  result[0].score !== null ||
  result[0].bucket !== "UNSCORED" ||
  result[0].scorePolicyVersion !== null ||
  result[0].scoreBreakdown !== null ||
  result[0].contacts.length !== 0
)
  throw new Error("FARGO_CAPTURED_SOURCE_PROJECTION_FAILED");
const output = {
  mode: input.mode,
  projectedRows: result.length,
  sourceRecordId: result[0].evidence[0].recordId,
  signal: result[0].signal,
  score: result[0].score,
  bucket: result[0].bucket,
  contacts: result[0].contacts.length,
  rawHash: result[0].evidence[0].rawHash,
  rawSourceHashVerified: input.rawSourceHashVerified,
  httpRequests: 0,
  cloudWrites: 0,
  notAuthenticatedApiOrDbReadback: true,
};
fs.writeFileSync(`${prefix}.replay-result.json`, JSON.stringify(output, null, 2) + "\n");
console.log(JSON.stringify(output));
