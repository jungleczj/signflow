import { cookies } from "next/headers";

import { shouldStartOpportunityPreview } from "../../opportunities/preview-session";
import { NewProjectForm } from "./new-project-form";

export default async function NewProjectPage() {
  const cookieStore = await cookies();
  return <NewProjectForm preview={shouldStartOpportunityPreview(cookieStore.getAll())} />;
}
