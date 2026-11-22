export function validProposalDimension(value: number | null): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function formatProposalDimension(value: number | null): string {
  if (!validProposalDimension(value)) return "Not measured";
  const hundredths = Math.round(value * 100);
  const feet = Math.floor(hundredths / 1200);
  const inches = (hundredths % 1200) / 100;
  return [feet ? `${feet} ft` : "", inches || !feet ? `${inches} in` : ""]
    .filter(Boolean)
    .join(" ");
}

export function formatProposalDate(value: string | null | undefined): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "Not available";
  return (
    new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(new Date(value)) + " UTC"
  );
}

export function formatProposalMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}
