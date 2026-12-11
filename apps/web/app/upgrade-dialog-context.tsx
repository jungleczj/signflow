"use client";

import { createContext, useContext, type ReactNode } from "react";

export type OpenUpgradeDialog = () => void;

const UpgradeDialogContext = createContext<OpenUpgradeDialog | null>(null);

/** Shares the single ApplicationShell upgrade dialog with nested paid actions. */
export function UpgradeDialogProvider({
  open,
  children,
}: Readonly<{ open: OpenUpgradeDialog; children: ReactNode }>) {
  return (
    <UpgradeDialogContext.Provider value={open}>
      {children}
    </UpgradeDialogContext.Provider>
  );
}

/** Returns the shell dialog opener; no-op when used outside the shell. */
export function useUpgradeDialog(): OpenUpgradeDialog {
  return useContext(UpgradeDialogContext) ?? (() => {});
}
