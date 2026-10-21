export type CloudVerificationEnvironment = Readonly<
  Record<string, string | undefined>
>;

export function readCloudVerificationAuth(
  environment: CloudVerificationEnvironment,
): Readonly<{ email: string; password: string }> {
  const email = required(environment, "G1_REAL_EMAIL").trim();
  const password = required(environment, "G1_REAL_PASSWORD");
  return Object.freeze({ email, password });
}

function required(
  environment: CloudVerificationEnvironment,
  name: "G1_REAL_EMAIL" | "G1_REAL_PASSWORD",
): string {
  const value = environment[name];
  if (!value) throw new Error(`G1_REAL_ENVIRONMENT_REQUIRED:${name}`);
  return value;
}
