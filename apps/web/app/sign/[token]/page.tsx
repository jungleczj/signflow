import type { Metadata } from "next";

import { SignScreen } from "./sign-screen";

export const metadata: Metadata = {
  title: "Sign proposal · SignFlow",
  description: "Review and sign your SignFlow proposal.",
};

export default async function SignPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <SignScreen token={token} />;
}
