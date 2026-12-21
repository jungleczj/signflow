import { describe, expect, it } from "vitest";

import {
  surveyPhotoEditorPath,
  surveyPhotoEditorSignInPath,
} from "./survey-photo-edit-navigation";

describe("survey photo editor navigation", () => {
  it("keeps the requested editor mode inside the sign-in next target", () => {
    const editorPath = surveyPhotoEditorPath("41", "301", "square");

    expect(editorPath).toBe("/projects/41/survey-photos/301/edit?mode=square");
    expect(surveyPhotoEditorSignInPath(editorPath)).toBe(
      "/login?next=%2Fprojects%2F41%2Fsurvey-photos%2F301%2Fedit%3Fmode%3Dsquare",
    );
  });
});
