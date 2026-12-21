/** Preserve one reviewed public original unchanged in private Storage, then check it byte-for-byte. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(
  new URL("../../apps/web/package.json", import.meta.url),
);
const { createClient } = require("@supabase/supabase-js");
const project = "https://cqgahycxekkmjgowwldo.supabase.co";
const bucketName = "discovery-originals";
const maximumBytes = 32_000_000;
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const action = process.argv[2];
assert(["prepare", "store", "verify"].includes(action));
const manifest = await readFile(resolve(process.argv[3], "manifest.json"));
assert.equal(sha(manifest), process.argv[4]);
const [, attachment] = JSON.parse(manifest);
assert.equal(attachment.kind, "ATTACHMENT");
assert.equal(attachment.status, 200);
assert.equal(attachment.bodyComplete, true);
assert.match(attachment.rawFile, /^[0-9a-f]{64}\.response$/);
const body = await readFile(resolve(process.argv[3], attachment.rawFile));
assert.equal(body.length, attachment.bytes);
assert(
  body.length <= maximumBytes && body.subarray(0, 5).toString() === "%PDF-",
);
const hash = sha(body);
assert.equal(attachment.rawHash, `sha256:${hash}`);
const objectPath = `sha256/${hash}.pdf`;
const intent = `discovery-original:sha256:${hash}`;

if (action === "prepare") {
  console.log(
    JSON.stringify({
      bucket: bucketName,
      objectPath,
      bytes: body.length,
      hash: attachment.rawHash,
      intent,
    }),
  );
  process.exit(0);
}

const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(new URL(url).origin, project, "DISCOVERY_STORAGE_WRONG_PROJECT");
const secret =
  process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
assert(
  secret?.startsWith("sb_secret_") || secret?.split(".").length === 3,
  "DISCOVERY_STORAGE_SECRET_MISSING",
);
const publicKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
assert(
  publicKey !== secret &&
    (publicKey?.startsWith("sb_publishable_") ||
      publicKey?.split(".").length === 3),
);
const options = {
  auth: { autoRefreshToken: false, persistSession: false },
  global: {
    fetch: (input, init) =>
      fetch(input, {
        ...init,
        redirect: "error",
        signal: AbortSignal.timeout(90_000),
      }),
  },
};
const admin = createClient(project, secret, options);
const publicClient = createClient(project, publicKey, options);
const check = (result, stage) => {
  if (result.error) {
    const status = Number(result.error.statusCode ?? result.error.status);
    throw new Error(
      `DISCOVERY_STORAGE_${stage}_${Number.isInteger(status) ? status : "ERROR"}`,
    );
  }
  return result.data;
};

let created = false;
let uploaded = false;
const buckets = check(await admin.storage.listBuckets(), "LIST_BUCKETS");
let bucket = buckets.find(({ id }) => id === bucketName);
if (!bucket && action === "store") {
  check(
    await admin.storage.createBucket(bucketName, {
      public: false,
      fileSizeLimit: maximumBytes,
      allowedMimeTypes: ["application/pdf"],
    }),
    "CREATE_BUCKET",
  );
  created = true;
  bucket = check(await admin.storage.getBucket(bucketName), "READ_BUCKET");
}
assert(bucket?.public === false, "DISCOVERY_STORAGE_PRIVATE_BUCKET_REQUIRED");
assert.equal(Number(bucket.file_size_limit), maximumBytes);
assert.deepEqual(bucket.allowed_mime_types, ["application/pdf"]);
const objects = admin.storage.from(bucketName);

const prefix = "sha256";
const objectName = `${hash}.pdf`;
const children = check(
  await objects.list(prefix, { limit: 2, search: objectName }),
  "LIST_OBJECT",
);
const existing = children.filter(({ name }) => name === objectName);
assert(existing.length <= 1);
if (!existing.length && action === "store") {
  check(
    await objects.upload(objectPath, body, {
      contentType: "application/pdf",
      upsert: false,
    }),
    "UPLOAD",
  );
  uploaded = true;
}
assert(existing.length === 1 || uploaded, "DISCOVERY_STORAGE_OBJECT_MISSING");
const downloaded = Buffer.from(
  await check(await objects.download(objectPath), "DOWNLOAD").arrayBuffer(),
);
assert.equal(
  downloaded.length,
  body.length,
  "DISCOVERY_STORAGE_BODY_SIZE_CHANGED",
);
assert.equal(sha(downloaded), hash, "DISCOVERY_STORAGE_BODY_HASH_CHANGED");
const anon = await publicClient.storage.from(bucketName).download(objectPath);
assert(
  anon.error && anon.data === null,
  "DISCOVERY_STORAGE_ANON_DOWNLOAD_ALLOWED",
);
const publicRoute = await fetch(
  `${project}/storage/v1/object/public/${bucketName}/${objectPath}`,
  { redirect: "manual", signal: AbortSignal.timeout(15_000) },
);
assert(
  [400, 401, 403, 404].includes(publicRoute.status),
  "DISCOVERY_STORAGE_PUBLIC_ROUTE_OPEN",
);
await publicRoute.body?.cancel();
console.log(
  JSON.stringify({
    projectRef: "cqgahycxekkmjgowwldo",
    bucket: bucketName,
    objectPath,
    bytes: body.length,
    hash: attachment.rawHash,
    intent,
    private: true,
    anonymousDownloadBlocked: true,
    publicRouteStatus: publicRoute.status,
    downloadHashVerified: true,
    bucketCreated: created,
    objectUploaded: uploaded,
    checkedAt: new Date().toISOString(),
  }),
);
