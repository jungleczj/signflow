"use client";

import { useState } from "react";

import { submitProjectSign, type AddProjectSignInput } from "../../../src/lib/projects/project-sign-client";
import type { AddProjectSignResult } from "../../../src/lib/projects/supabase-project-port";

export function ProjectSignForm({
  projectId,
  expectedVersion,
  placement,
  onSaved,
}: Readonly<{
  projectId: string;
  expectedVersion: number;
  placement?: Readonly<{ mapId: string; x: number; y: number }>;
  onSaved: (result: AddProjectSignResult, input: AddProjectSignInput) => void | Promise<void>;
}>) {
  const [state, setState] = useState<"IDLE" | "SAVING" | "ERROR">("IDLE");
  const [error, setError] = useState<string | null>(null);

  return (
    <>
      <form
        className="project-sign-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (state === "SAVING") return;
          const form = event.currentTarget;
          const data = new FormData(form);
          setState("SAVING");
          setError(null);
          const input: AddProjectSignInput = {
            projectId,
            expectedVersion,
            name: String(data.get("name") ?? ""),
            color: String(data.get("color") ?? ""),
            pinShape: String(data.get("pinShape") ?? "WALL") as
              | "MONUMENT"
              | "WALL"
              | "PYLON",
            border: data.get("border") === "on",
            pinLabel: String(data.get("pinLabel") ?? ""),
            ...(placement ? { placement } : {}),
          };
          void submitProjectSign(input)
            .then(async (result) => {
              form.reset();
              await onSaved(result, input);
              setState("IDLE");
            })
            .catch((reason: unknown) => {
              setState("ERROR");
              setError(
                reason instanceof Error
                  ? reason.message
                  : "PROJECT_SIGN_REQUEST_FAILED",
              );
            });
        }}
      >
        <label className="project-sign-name">
          <span>Sign name</span>
          <input name="name" required maxLength={160} autoComplete="off" />
        </label>
        <label>
          <span>Shape</span>
          <select name="pinShape" defaultValue="WALL">
            <option value="WALL">Wall</option>
            <option value="MONUMENT">Monument</option>
            <option value="PYLON">Pylon</option>
          </select>
        </label>
        <label>
          <span>Color</span>
          <input name="color" type="color" defaultValue="#c65a11" />
        </label>
        <label>
          <span>Pin label</span>
          <input
            name="pinLabel"
            required
            minLength={1}
            maxLength={3}
            defaultValue="A"
            autoComplete="off"
          />
        </label>
        <label className="checkbox-row">
          <input name="border" type="checkbox" defaultChecked />
          <span>Pin border</span>
        </label>
        <button
          className="button secondary"
          type="submit"
          disabled={state === "SAVING"}
        >
          {state === "SAVING" ? "Adding…" : "Add Sign"}
        </button>
      </form>
      {error ? (
        <p className="inline-error" role="alert">
          {error}
        </p>
      ) : null}
    </>
  );
}
