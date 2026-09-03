import { redirect } from "next/navigation";

export default async function OpportunityDetailPage({
  params,
}: Readonly<{ params: Promise<{ opportunityId: string }> }>) {
  const { opportunityId } = await params;
  redirect(
    `/opportunities?view=map&sort=score-desc&selected=${encodeURIComponent(opportunityId)}`,
  );
}
