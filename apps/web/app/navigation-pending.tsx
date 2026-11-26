"use client";

import React from "react";
import { useLinkStatus } from "next/link";

import styles from "./navigation-pending.module.css";

export function NavigationPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span className={styles.pending} role="status" aria-label="Opening page">
      •••
    </span>
  );
}
