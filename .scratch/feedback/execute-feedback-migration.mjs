import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const root = "/Users/chenzhijiang/Documents/ChatGPT/totti";
const file = process.env.SQL_FILE ?? `${root}/supabase/migrations/20261201010000_feedback_tickets.sql`;
const dbUrl = process.env.POSTGRES_URL_NON_POOLING;

if (!dbUrl) throw new Error("POSTGRES_URL_NON_POOLING_REQUIRED");

function stripLeadingComments(statement) {
  return statement
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .trim();
}

function splitSql(sql) {
  const statements = [];
  let current = "";
  let dollarTag = null;
  let inSingleQuote = false;
  let index = 0;

  while (index < sql.length) {
    if (dollarTag) {
      if (sql.startsWith(dollarTag, index)) {
        current += dollarTag;
        index += dollarTag.length;
        dollarTag = null;
      } else {
        current += sql[index];
        index += 1;
      }
      continue;
    }

    const character = sql[index];
    if (!inSingleQuote && character === "-" && sql[index + 1] === "-") {
      while (index < sql.length && sql[index] !== "\n") index += 1;
      continue;
    }
    if (character === "'") {
      inSingleQuote = !inSingleQuote;
      current += character;
      index += 1;
      continue;
    }
    if (!inSingleQuote && character === "$") {
      const match = sql.slice(index).match(/^\$[A-Za-z0-9_]*\$/);
      if (match) {
        dollarTag = match[0];
        current += dollarTag;
        index += dollarTag.length;
        continue;
      }
    }
    if (!inSingleQuote && character === ";") {
      const cleaned = stripLeadingComments(current);
      if (cleaned) statements.push(`${cleaned};`);
      current = "";
      index += 1;
      continue;
    }
    current += character;
    index += 1;
  }
  const cleaned = stripLeadingComments(current);
  if (cleaned) statements.push(cleaned);
  return statements;
}

const statements = splitSql(readFileSync(file, "utf8"));
const startStatement = Number(process.env.START_STATEMENT ?? "1");
const dryRun = process.env.DRY_RUN === "1";
console.log(
  `${dryRun ? "Previewing" : "Executing"} ${statements.length} SQL statements from ${startStatement}`,
);

for (const [index, statement] of statements.entries()) {
  const statementNumber = index + 1;
  if (statementNumber < startStatement) continue;
  if (dryRun) {
    console.log(`${statementNumber}: ${statement.split("\n")[0].slice(0, 100)}`);
    continue;
  }
  const result = spawnSync(
    "pnpm",
    [
      "--dir",
      root,
      "exec",
      "supabase",
      "db",
      "query",
      statement,
      "--db-url",
      dbUrl,
      "--output",
      "json",
      "--agent=no",
    ],
    { encoding: "utf8", env: process.env },
  );
  if (result.status !== 0) {
    console.error(`Statement ${statementNumber} failed`);
    console.error(statement.slice(0, 240));
    console.error(result.stderr || result.stdout);
    process.exit(result.status ?? 1);
  }
  console.log(`Statement ${statementNumber}/${statements.length} OK`);
}
console.log("Feedback migration complete");
