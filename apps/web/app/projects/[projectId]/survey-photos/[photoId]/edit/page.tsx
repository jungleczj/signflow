import { notFound, redirect } from "next/navigation";

import { readServerWorkspaceSession } from "../../../../../../src/lib/auth/server-workspace-access";
import { SurveyPhotoEditPage } from "./survey-photo-edit-page";
import {
  surveyPhotoEditorMode,
  surveyPhotoEditorPath,
  surveyPhotoEditorSignInPath,
} from "./survey-photo-edit-navigation";

export default async function Page({
  params,
  searchParams,
}: Readonly<{
  params: Promise<{ projectId: string; photoId: string }>;
  searchParams: Promise<{ mode?: string | readonly string[] }>;
}>) {
  const [{ projectId, photoId }, query, session] = await Promise.all([
    params,
    searchParams,
    readServerWorkspaceSession(),
  ]);
  if (!/^[1-9]\d*$/.test(projectId) || !/^[1-9]\d*$/.test(photoId)) notFound();
  if (session.access === "PUBLIC") {
    const editorPath = surveyPhotoEditorPath(
      projectId,
      photoId,
      surveyPhotoEditorMode(query.mode),
    );
    redirect(surveyPhotoEditorSignInPath(editorPath));
  }
  return <SurveyPhotoEditPage projectId={projectId} photoId={photoId} />;
}
