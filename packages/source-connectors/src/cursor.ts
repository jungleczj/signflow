export type SourceCursor = Readonly<{
  value: string;
  tieBreakers: readonly string[];
}>;

export function encodeCursor(cursor: SourceCursor): string {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function decodeCursor(value: string): SourceCursor {
  try {
    const parsed = JSON.parse(
      Buffer.from(value, "base64url").toString("utf8"),
    ) as Partial<SourceCursor> | null;
    if (
      !parsed?.value ||
      !Array.isArray(parsed.tieBreakers) ||
      parsed.tieBreakers.length === 0 ||
      !parsed.tieBreakers.every((value) => typeof value === "string" && value)
    ) {
      throw new Error("SOURCE_CURSOR_INVALID");
    }
    return { value: parsed.value, tieBreakers: parsed.tieBreakers };
  } catch (error) {
    if (error instanceof Error && error.message === "SOURCE_CURSOR_INVALID") {
      throw error;
    }
    throw new Error("SOURCE_CURSOR_INVALID", { cause: error });
  }
}
