import { createServerSecretSupabaseClient } from "../supabase/server-secret";
import { checkKnownOfficialSources } from "./official-source-check";

type ClaimedJob = Readonly<{
  jobId: string;
  jurisdictionKey: string;
  status: string;
  leaseToken: string;
}>;

/** The claim makes a request wake-up and scheduled recovery safe to race. */
export async function executeSignCodeDiscoveryJob(
  jobId: string,
): Promise<boolean> {
  if (!/^[1-9]\d*$/.test(jobId)) return false;
  const client = createServerSecretSupabaseClient();
  const claim = await client.rpc("claim_sign_code_discovery_job", {
    p_job_id: jobId,
  });
  if (claim.error) throw new Error("SIGN_CODE_JOB_CLAIM_FAILED");
  const job = claim.data as ClaimedJob | null;
  if (!job || job.status !== "RUNNING" || !job.leaseToken) return false;

  const now = new Date();
  const fallback = {
    outcome: "SOURCE_UNAVAILABLE",
    sourceUrls: [] as readonly string[],
    sourceSha256: null,
    candidatePayload: null,
    checkedAt: now.toISOString(),
    nextCheckAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  };
  const check = await checkKnownOfficialSources(job.jurisdictionKey).catch(
    () => fallback,
  );
  const hasCandidate =
    check.candidatePayload !== null && check.candidatePayload !== undefined;
  const saved = await client.rpc(
    hasCandidate
      ? "complete_sign_code_discovery_with_candidate"
      : "complete_sign_code_discovery_job",
    {
      p_job_id: job.jobId,
      p_lease_token: job.leaseToken,
      p_outcome: check.outcome,
      p_source_urls: check.sourceUrls,
      p_source_sha256: check.sourceSha256,
      p_checked_at: check.checkedAt,
      p_next_check_at: check.nextCheckAt,
      p_error_code:
        check.outcome === "SOURCE_UNAVAILABLE"
          ? "OFFICIAL_SOURCE_UNAVAILABLE"
          : null,
      ...(hasCandidate ? { p_candidate_payload: check.candidatePayload } : {}),
    },
  );
  if (saved.error) throw new Error("SIGN_CODE_JOB_COMPLETE_FAILED");
  return true;
}
