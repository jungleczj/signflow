import { createClient } from "../../apps/web/node_modules/@supabase/supabase-js/dist/index.mjs";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("SERVER_SUPABASE_CONFIG_REQUIRED");

const openApiResponse = await fetch(`${url}/rest/v1/`, {
  headers: {
    apikey: key,
    authorization: `Bearer ${key}`,
    accept: "application/openapi+json",
    "accept-profile": "api",
  },
});
if (!openApiResponse.ok) {
  throw new Error(`OPENAPI_READ_FAILED:${openApiResponse.status}`);
}
const openApi = await openApiResponse.json();
const paths = openApi.paths ?? {};

const client = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const bucketResult = await client.storage.getBucket("project-assets");
if (bucketResult.error) {
  throw new Error(`BUCKET_READ_FAILED:${bucketResult.error.message}`);
}

console.log(
  JSON.stringify(
    {
      rpc: {
        projectMockupWorkspace:
          typeof paths["/rpc/project_mockup_workspace"] === "object",
        applyMockupCommand:
          typeof paths["/rpc/apply_mockup_command"] === "object",
        completeMockupCleanup:
          typeof paths["/rpc/complete_mockup_cleanup"] === "object",
        addProjectSign:
          typeof paths["/rpc/add_project_sign"] === "object",
      },
      bucket: {
        id: bucketResult.data.id,
        public: bucketResult.data.public,
        fileSizeLimit: bucketResult.data.file_size_limit,
        allowedMimeTypes: bucketResult.data.allowed_mime_types,
      },
    },
    null,
    2,
  ),
);
