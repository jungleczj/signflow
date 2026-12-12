"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  defaultWorkspaceSettings,
  mergeWorkspaceSettings,
  type WorkspaceSettingsValues,
} from "./workspace-settings-model";
import { setSiteLanguage } from "../site-language";

type SaveState = "idle" | "saving" | "saved" | "error";

interface ReadResponse {
  values?: unknown;
  version?: number;
  organization?: { name?: string };
  members?: WorkspaceMemberView[];
}

export interface WorkspaceMemberView {
  id: string;
  userId: string;
  email: string;
  displayName: string | null;
  role: string;
  status: string;
  joinedAt: string;
}

export function useWorkspaceSettings(member: boolean) {
  const [values, setValues] = useState<WorkspaceSettingsValues>(() =>
    defaultWorkspaceSettings(),
  );
  const [members, setMembers] = useState<WorkspaceMemberView[]>([]);
  const [version, setVersion] = useState(0);
  const [loading, setLoading] = useState(member);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/workspace-settings", {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("READ_FAILED");
      const body = (await response.json()) as ReadResponse;
      if (!mounted.current) return;
      const merged = mergeWorkspaceSettings(body.values, body.organization?.name);
      setValues(merged);
      setSiteLanguage(merged.preferences.language);
      setVersion(typeof body.version === "number" ? body.version : 0);
      if (Array.isArray(body.members)) setMembers(body.members);
    } catch {
      if (mounted.current) setSaveState("error");
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!member) {
      setLoading(false);
      return () => { mounted.current = false; };
    }
    setLoading(true);
    void load();
    return () => { mounted.current = false; };
  }, [member, load]);

  const patch = useCallback(
    (updater: (current: WorkspaceSettingsValues) => WorkspaceSettingsValues) => {
      setValues((current) => updater(current));
      setSaveState("idle");
    },
    [],
  );

  const save = useCallback(async (nextValues?: WorkspaceSettingsValues) => {
    if (!member) return;
    setSaveState("saving");
    try {
      const response = await fetch("/api/workspace-settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ values: nextValues ?? values, expectedVersion: version }),
      });
      if (!response.ok) throw new Error(`SAVE_FAILED_${response.status}`);
      const body = (await response.json()) as { version?: number };
      if (typeof body.version === "number") setVersion(body.version);
      setSaveState("saved");
    } catch {
      setSaveState("error");
    }
  }, [member, values, version]);

  return {
    values, members, version, loading, saveState,
    patch, save, reload: load,
  };
}
