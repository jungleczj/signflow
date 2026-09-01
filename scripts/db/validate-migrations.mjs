import { readFileSync, readdirSync, statSync } from "node:fs";
import { extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const rules = [
  {
    code: "DROP_OBJECT",
    pattern: /\bdrop\s+(?:database|schema|table)\b/i,
    message: "Dropping databases, schemas, or tables is forbidden.",
  },
  {
    code: "TRUNCATE",
    pattern: /\btruncate(?:\s+table)?\b/i,
    message: "TRUNCATE is forbidden in the single production project.",
  },
  {
    code: "RLS_DISABLED",
    pattern: /\bdisable\s+row\s+level\s+security\b/i,
    message: "Disabling row-level security is forbidden.",
  },
  {
    code: "PUBLIC_PRIVILEGE",
    pattern:
      /\bgrant\s+(?:all|insert|update|delete|truncate|references|trigger|create)\b[\s\S]*?\bto\s+public\b/i,
    message: "High privileges must not be granted to PUBLIC.",
  },
  {
    code: "MANAGED_SCHEMA_MUTATION",
    pattern:
      /\b(?:create|alter|drop)\s+(?:table|view|function|schema)\s+(?:if\s+(?:not\s+)?exists\s+)?(?:auth|storage|realtime)\./i,
    message: "Supabase-managed schemas must not be modified.",
  },
  {
    code: "EXTENSION_VERSION_PIN",
    pattern:
      /\b(?:create|alter)\s+extension\b[\s\S]*?\bversion\s+['"][^'"]+['"]/i,
    message: "Supabase ignores explicit extension versions; omit VERSION.",
  },
];

function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--.*$/gm, "");
}

function lineForOffset(sql, offset) {
  return sql.slice(0, offset).split("\n").length;
}

export function validateMigrationSql(file, sql) {
  const sanitized = stripComments(sql);
  const findings = [];

  for (const statement of sanitized.split(";")) {
    const normalized = statement.trim();
    if (normalized.length === 0) continue;
    const offset = sanitized.indexOf(statement);

    if (
      /^delete\s+from\b/i.test(normalized) &&
      !/\bwhere\b/i.test(normalized)
    ) {
      findings.push({
        code: "UNBOUNDED_DELETE",
        file,
        line: lineForOffset(sanitized, offset),
        message: "DELETE requires an explicit WHERE clause.",
      });
      continue;
    }

    if (
      /^update\s+\S+\s+set\b/i.test(normalized) &&
      !/\bwhere\b/i.test(normalized)
    ) {
      findings.push({
        code: "UNBOUNDED_UPDATE",
        file,
        line: lineForOffset(sanitized, offset),
        message: "UPDATE requires an explicit WHERE clause.",
      });
      continue;
    }

    for (const rule of rules) {
      const match = rule.pattern.exec(normalized);
      if (!match) continue;
      findings.push({
        code: rule.code,
        file,
        line: lineForOffset(sanitized, offset + match.index),
        message: rule.message,
      });
      break;
    }
  }

  return findings;
}

function collectSqlFiles(directory) {
  if (!statExists(directory)) return [];
  return readdirSync(directory)
    .flatMap((entry) => {
      const path = join(directory, entry);
      return statSync(path).isDirectory() ? collectSqlFiles(path) : [path];
    })
    .filter((path) => extname(path) === ".sql")
    .sort();
}

function statExists(path) {
  try {
    statSync(path);
    return true;
  } catch (error) {
    if (error?.code === "ENOENT") return false;
    throw error;
  }
}

export function validateDatabaseFiles(root = process.cwd()) {
  const files = [
    ...collectSqlFiles(resolve(root, "supabase/schemas")),
    ...collectSqlFiles(resolve(root, "supabase/migrations")),
  ];

  return files.flatMap((path) =>
    validateMigrationSql(relative(root, path), readFileSync(path, "utf8")),
  );
}

function isMainModule() {
  return (
    Boolean(process.argv[1]) &&
    import.meta.url === pathToFileURL(process.argv[1]).href
  );
}

if (isMainModule()) {
  const findings = validateDatabaseFiles();
  if (findings.length > 0) {
    for (const finding of findings) {
      console.error(
        `${finding.file}:${finding.line} [${finding.code}] ${finding.message}`,
      );
    }
    process.exitCode = 1;
  } else {
    console.log("Database migration validation passed.");
  }
}
