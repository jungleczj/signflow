"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";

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

/**
 * Registers the shell dialog opener for page components that render
 * ApplicationShell themselves. Those ancestors are outside the provider, so
 * this bridge must live in the provider's child subtree.
 */
export function UpgradeDialogBridge({
  onReady,
}: Readonly<{ onReady: (open: OpenUpgradeDialog) => void }>) {
  const open = useUpgradeDialog();
  useEffect(() => {
    onReady(open);
  }, [onReady, open]);
  return null;
}
