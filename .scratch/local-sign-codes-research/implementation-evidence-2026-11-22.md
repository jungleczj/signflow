# Local Sign Codes integration evidence — 2026-11-22

- OBSERVED: PO approved the preview and requested state matching, Fontana city rules, then concise values with expandable detail.
- OUR DESIGN: `apps/web/src/lib/sign-codes/` resolves structured state/country/city/sign type against dated official references. Fontana commercial-wall conditions show area ratio/caps, separate permit and issuance charges, and eave-line limit. No parcel approval is inferred.
- OBSERVED: resolver + component tests 18/18 passed; Web typecheck, scoped ESLint, Prettier and diff checks exited 0. Integrated Playwright suite 8/8 passed, including cross-state/address refresh/error clearing, Fontana default-collapsed sources, and five viewports with multiple sign elements. Test API reads are fixtures; all business writes are blocked.
- OBSERVED: authenticated local Chrome displayed Fontana, CA and the three concise metrics. No real writes, paid calls, migration, deployment or push were performed.
- INFERRED: the current Project schema has one project Site and no per-Sign site relation; a known Sign uses that unique Site. Missing/ambiguous locations stay unavailable.
- Limit: most states provide state reference sources only; municipal numeric limits are not established outside explicitly matched Fontana conditions. Fontana jurisdiction, zoning, frontage and approved sign program remain project inputs. See `apps/web/src/lib/sign-codes/fontana-reference.md` for exact evidence and retrieval limits.
