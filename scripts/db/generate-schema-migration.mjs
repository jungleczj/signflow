import { readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

export async function composeSchemaMigration(root, schemaFiles) {
  if (schemaFiles.length === 0) {
    throw new Error("SCHEMA_FILES_REQUIRED");
  }

  const chunks = [];
  for (const file of schemaFiles) {
    assertSafeFileName(file, "SCHEMA_FILE_INVALID");
    const path = join(root, "supabase", "schemas", file);
    const sql = await readFile(path, "utf8");
    chunks.push(`-- source: supabase/schemas/${file}\n${sql.trimEnd()}\n`);
  }

  return chunks.join("\n");
}

export async function generateSchemaMigration(root, outputFile, schemaFiles) {
  assertSafeFileName(outputFile, "MIGRATION_FILE_INVALID");
  if (!/^\d{14}_[a-z0-9_]+\.sql$/.test(outputFile)) {
    throw new Error("MIGRATION_FILE_INVALID");
  }

  const sql = await composeSchemaMigration(root, schemaFiles);
  const outputPath = join(root, "supabase", "migrations", outputFile);

  try {
    await writeFile(outputPath, sql, { encoding: "utf8", flag: "wx" });
  } catch (error) {
    if (error?.code === "EEXIST") {
      throw new Error("MIGRATION_ALREADY_EXISTS", { cause: error });
    }
    throw error;
  }

  return outputPath;
}

function assertSafeFileName(file, code) {
  if (basename(file) !== file || !file.endsWith(".sql")) {
    throw new Error(code);
  }
}

function isMainModule() {
  return (
    Boolean(process.argv[1]) &&
    import.meta.url === pathToFileURL(process.argv[1]).href
  );
}

if (isMainModule()) {
  const [outputFile, ...schemaFiles] = process.argv.slice(2);
  if (!outputFile) {
    throw new Error("MIGRATION_FILE_REQUIRED");
  }
  const outputPath = await generateSchemaMigration(
    process.cwd(),
    outputFile,
    schemaFiles,
  );
  console.log(`Generated ${outputPath}`);
}
