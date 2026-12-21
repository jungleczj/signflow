# Thin text placement readback — 2026-11-14

- OBSERVED: text preparation, prompt and editor readback contracts allow positive optional heightRatio. The server's saved-job mapper instead rejected heightRatio below 0.01. Claim mapping does not invoke this function; no claim failure is asserted.
- OBSERVED: regression uses real Inter glyph paths for 100 `W` characters and `prepareMockupTextComposition` for 2400×1600. Its returned positive heightRatio is below 0.01. Passing that placement through the actual saved-job read mapper failed with `MOCKUP_JOB_INVALID` before the fix (12 other tests passed).
- OUR DESIGN: change only the height lower bound to reject <=0, matching the accepted source contract. No rounding, geometric resizing, permission, provider, queue or billing changes. Keep negative, zero, NaN, Infinity and >1 rejected.
- OBSERVED: `pnpm --dir apps/web exec vitest run mockup-generation-server mockup-generation-client mockup-text-prepare mockup-generation-input --silent` exited 0, 44 tests / 4 files. `pnpm --filter @signflow/web typecheck` and `pnpm --filter @signflow/web lint` exited 0. Raw log `unit.log.gz`.
- LIMIT: no paid image was generated and the user's real-account failure has not been attributed conclusively to this edge case. Product Owner / Codex retains real text-generation acceptance.
- Integration: new regression test is tracked normally; exact task delta is archived because the runtime mapper contains previous WIP not present at HEAD. Before/after SHA256 defines the replay baseline. No unrelated dirty source is committed.
