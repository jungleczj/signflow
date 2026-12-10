"use client";

import { useCallback, useEffect, useState } from "react";

import {
  PricingSettings,
  type PricingSettingsSnapshot,
  type PricingSettingsValues,
} from "./pricing-settings";
import { validPricingBookValues } from "../../src/lib/pricing/pricing-settings-http";

type State =
  | Readonly<{ status: "LOADING" }>
  | Readonly<{ status: "ERROR"; message: string }>
  | Readonly<{ status: "READY"; snapshot: PricingSettingsSnapshot | null }>;

export function ConnectedPricingSettings({
  member,
  settingsTabs,
}: Readonly<{
  member: boolean;
  settingsTabs?: readonly Readonly<{ label: string; href: string }>[];
}>) {
  const [loadRevision, setLoadRevision] = useState(0);
  const [state, setState] = useState<State>({ status: "LOADING" });
  const reload = useCallback(() => setLoadRevision((value) => value + 1), []);

  useEffect(() => {
    if (!member) return;
    const controller = new AbortController();
    setState({ status: "LOADING" });
    void fetch("/api/pricing-settings", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error("Pricing settings could not be loaded.");
        const result: unknown = await response.json();
        if (
          !result ||
          typeof result !== "object" ||
          !("version" in result) ||
          !Number.isSafeInteger(result.version) ||
          !("values" in result) ||
          (result.values !== null && !validPricingBookValues(result.values))
        )
          throw new Error("The saved price book is invalid.");
        return {
          values: result.values,
          version: Number(result.version),
        };
      })
      .then((snapshot) => {
        if (!controller.signal.aborted)
          setState({
            status: "READY",
            snapshot:
              snapshot.values && snapshot.version > 0
                ? { values: snapshot.values, version: snapshot.version }
                : null,
          });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setState({
            status: "ERROR",
            message:
              error instanceof Error
                ? error.message
                : "Pricing settings could not be loaded.",
          });
      });
    return () => controller.abort();
  }, [member, loadRevision]);

  async function save(
    values: PricingSettingsValues,
    expectedVersion: number,
  ): Promise<PricingSettingsSnapshot> {
    const response = await fetch("/api/pricing-settings", {
      method: "PUT",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        values,
        expectedVersion,
        idempotencyKey: crypto.randomUUID(),
      }),
    });
    if (!response.ok)
      throw new Error(
        response.status === 409
          ? "Pricing changed in another tab. Reload before saving."
          : "Pricing settings could not be saved.",
      );
    const result: unknown = await response.json();
    if (
      !result ||
      typeof result !== "object" ||
      !("values" in result) ||
      !validPricingBookValues(result.values) ||
      !("version" in result) ||
      !Number.isSafeInteger(result.version)
    )
      throw new Error("The saved price book is invalid.");
    return { values: result.values, version: Number(result.version) };
  }

  return (
    <PricingSettings
      key={
        state.status === "READY"
          ? `ready:${state.snapshot?.version ?? 0}`
          : state.status
      }
      settingsTabs={settingsTabs}
      initialValues={
        state.status === "READY" ? state.snapshot?.values : undefined
      }
      initialVersion={
        state.status === "READY" ? state.snapshot?.version : undefined
      }
      loading={member && state.status === "LOADING"}
      loadError={state.status === "ERROR" ? state.message : undefined}
      onReload={member ? reload : undefined}
      onSave={member && state.status === "READY" ? save : undefined}
    />
  );
}
