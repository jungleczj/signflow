import { cookies } from "next/headers";

import { shouldStartOpportunityPreview } from "../opportunities/preview-session";
import { ProjectList } from "./project-list";

export default async function ProjectsPage() {
  const cookieStore = await cookies();
  return <ProjectList initialPreview={shouldStartOpportunityPreview(cookieStore.getAll())} />;
}
