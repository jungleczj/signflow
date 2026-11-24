import hashlib
import json
import re
import sys
from pathlib import Path

root = Path(sys.argv[1])
catalog = json.loads(Path(sys.argv[2]).read_text())["rows"]
pattern = re.compile(
    r"create\s+(?:or\s+replace\s+)?function\s+((?:api|private)\.\w+)\s*\((.*?)\)\s*returns\b.*?\bas\s+(\$\w*\$)(.*?)\3",
    re.I | re.S,
)
bodies = []
for source in sorted((root / "supabase/schemas").glob("*.sql")):
    for match in pattern.finditer(source.read_text()):
        bodies.append((match[1].lower(), str(source.relative_to(root)), hashlib.md5(match[4].encode()).hexdigest()))
focus = []
for row in catalog:
    name = row["schema_name"] + "." + row["function_name"]
    if any(key in name for key in ("mockup_generation", "mockup_card", "upload_artwork_to_photo")):
        focus.append({"name": name, "identityArguments": row["identity_arguments"], "bodyHash": row["body_hash"],
                      "matchingSourceBodies": [source for n, source, digest in bodies if n == name and digest == row["body_hash"]]})
print(json.dumps({"remoteFunctionCount": len(catalog), "parsedLocalBodies": len(bodies),
    "comparison": "Exact pg_proc.prosrc bytes (MD5), not whitespace-normalized; function signature/security/grants/schema objects are separate checks.",
    "mockupFunctionMatches": focus}, indent=2))
