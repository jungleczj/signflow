export type ImageCleanupCapability = Readonly<{
  available: boolean;
  code:
    | "READY"
    | "AI_CREDENTIAL_MISSING"
    | "AI_MODEL_EVALUATION_REQUIRED"
    | "AI_EXECUTOR_DISABLED"
    | "AI_QA_REQUIRED";
  primary: "FLUX Fill";
  fallback: "Gemini Image";
}>;

export function imageCleanupCapability(
  environment: Readonly<Record<string, string | undefined>>,
): ImageCleanupCapability {
  if (!environment.BFL_API_KEY)
    return {
      available: false,
      code: "AI_CREDENTIAL_MISSING",
      primary: "FLUX Fill",
      fallback: "Gemini Image",
    };
  if (environment.BFL_FILL_EVALUATED !== "1")
    return {
      available: false,
      code: "AI_MODEL_EVALUATION_REQUIRED",
      primary: "FLUX Fill",
      fallback: "Gemini Image",
    };
  if (environment.BFL_CLEANUP_EXECUTOR_ENABLED !== "1")
    return {
      available: false,
      code: "AI_EXECUTOR_DISABLED",
      primary: "FLUX Fill",
      fallback: "Gemini Image",
    };
  if (environment.BFL_CLEANUP_QA_APPROVED !== "1")
    return {
      available: false,
      code: "AI_QA_REQUIRED",
      primary: "FLUX Fill",
      fallback: "Gemini Image",
    };
  return {
    available: true,
    code: "READY",
    primary: "FLUX Fill",
    fallback: "Gemini Image",
  };
}

export async function submitFluxFill(
  input: Readonly<{
    apiKey: string;
    imageBase64: string;
    maskBase64: string;
    prompt: string;
    fetcher?: typeof fetch;
  }>,
): Promise<Readonly<{ id: string; pollingUrl: string }>> {
  const fetcher = input.fetcher ?? fetch;
  const response = await fetcher("https://api.bfl.ai/v1/flux-pro-1.0-fill", {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-key": input.apiKey,
    },
    body: JSON.stringify({
      image: input.imageBase64,
      mask: input.maskBase64,
      prompt: input.prompt,
      steps: 50,
      guidance: 30,
      output_format: "png",
      safety_tolerance: 2,
    }),
  });
  if (!response.ok)
    throw new Error(`FLUX_FILL_SUBMIT_FAILED:${response.status}`);
  const body = (await response.json()) as {
    id?: unknown;
    polling_url?: unknown;
  };
  if (
    typeof body.id !== "string" ||
    typeof body.polling_url !== "string" ||
    !/^https:\/\/api(?:\.(?:eu|us))?\.bfl\.ai\//.test(body.polling_url)
  )
    throw new Error("FLUX_FILL_RESPONSE_INVALID");
  return { id: body.id, pollingUrl: body.polling_url };
}

export async function pollFluxFill(
  input: Readonly<{
    apiKey: string;
    pollingUrl: string;
    fetcher?: typeof fetch;
    wait?: (milliseconds: number) => Promise<void>;
    maxAttempts?: number;
  }>,
): Promise<string> {
  if (!/^https:\/\/api(?:\.(?:eu|us))?\.bfl\.ai\//.test(input.pollingUrl))
    throw new Error("FLUX_POLL_URL_INVALID");
  const fetcher = input.fetcher ?? fetch;
  const wait =
    input.wait ??
    ((milliseconds) =>
      new Promise((resolve) => setTimeout(resolve, milliseconds)));
  const attempts = Math.min(30, Math.max(1, input.maxAttempts ?? 20));
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (attempt > 0) await wait(750);
    const response = await fetcher(input.pollingUrl, {
      headers: { accept: "application/json", "x-key": input.apiKey },
    });
    if (!response.ok)
      throw new Error(`FLUX_FILL_POLL_FAILED:${response.status}`);
    const body = (await response.json()) as {
      status?: unknown;
      result?: { sample?: unknown };
    };
    if (body.status === "Ready") {
      if (
        typeof body.result?.sample !== "string" ||
        !/^https:\/\/delivery\.[a-z0-9.-]*bfl\.ai\//i.test(body.result.sample)
      )
        throw new Error("FLUX_FILL_RESULT_INVALID");
      return body.result.sample;
    }
    if (
      body.status === "Error" ||
      body.status === "Failed" ||
      body.status === "Request Moderated" ||
      body.status === "Content Moderated" ||
      body.status === "Task not found"
    )
      throw new Error(`FLUX_FILL_REJECTED:${String(body.status)}`);
  }
  throw new Error("FLUX_FILL_TIMEOUT");
}

export async function runFluxFillCleanup(
  input: Readonly<{
    apiKey: string;
    imageBytes: Uint8Array;
    maskBytes: Uint8Array;
    fetcher?: typeof fetch;
    wait?: (milliseconds: number) => Promise<void>;
  }>,
): Promise<Uint8Array> {
  const fetcher = input.fetcher ?? fetch;
  const submitted = await submitFluxFill({
    apiKey: input.apiKey,
    imageBase64: bytesToBase64(input.imageBytes),
    maskBase64: bytesToBase64(input.maskBytes),
    prompt:
      "Remove only the selected existing sign. Preserve every building line, door, window, brick joint, material, perspective, and all unselected pixels.",
    fetcher,
  });
  const resultUrl = await pollFluxFill({
    apiKey: input.apiKey,
    pollingUrl: submitted.pollingUrl,
    fetcher,
    wait: input.wait,
    maxAttempts: 20,
  });
  const response = await fetcher(resultUrl, {
    headers: { accept: "image/png" },
    redirect: "error",
  });
  if (
    !response.ok ||
    response.headers.get("content-type")?.split(";", 1)[0] !== "image/png"
  ) {
    throw new Error("FLUX_FILL_DOWNLOAD_INVALID");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!isPng(bytes)) throw new Error("FLUX_FILL_DOWNLOAD_INVALID");
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  }
  return btoa(binary);
}

function isPng(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}
