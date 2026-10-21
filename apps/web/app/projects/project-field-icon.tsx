export function ProjectFieldIcon({
  name,
}: Readonly<{ name: "pin" | "user" | "trash" | "plus" }>) {
  const path = name === "pin"
    ? <><path d="M12 21s6-5.2 6-11a6 6 0 1 0-12 0c0 5.8 6 11 6 11Z" /><circle cx="12" cy="10" r="2" /></>
    : name === "user"
      ? <><circle cx="12" cy="8" r="3" /><path d="M6 21c.4-4.1 2.4-6 6-6s5.6 1.9 6 6" /></>
      : name === "trash"
        ? <><path d="M5 7h14M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6" /></>
        : <path d="M12 5v14M5 12h14" />;
  return <svg aria-hidden="true" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7">{path}</svg>;
}
