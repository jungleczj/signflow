import type { FeedbackContext } from "./feedback-ticket-model";

export function collectFeedbackContext(): FeedbackContext {
  if (typeof window === "undefined") return {};

  const query = new URLSearchParams(window.location.search);
  const route = `${window.location.pathname}${window.location.search}`;
  const projectMatch = route.match(/\/projects\/(\d+)(?:\/|$)/);

  return {
    route: route.slice(0, 500),
    referrer: document.referrer.slice(0, 500),
    userAgent: window.navigator.userAgent.slice(0, 500),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    projectId: projectMatch?.[1] ?? null,
    signId: query.get("signId")?.slice(0, 120) ?? null,
    appVersion: process.env.NEXT_PUBLIC_APP_VERSION?.slice(0, 120) ?? "local",
    submittedAt: new Date().toISOString(),
  };
}
