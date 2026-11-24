# React hydration warning — 2026-11-14 read-only audit

- Owner: Codex, independent source review.
- Scope: Root layout, application shell, theme restoration and Mockup local draft initialization.
- Current result: **not reproduced**. The reported warning did not include its `+` / `-` element and attribute differences. Those differences remain necessary to identify the actual mismatch.
- No source edits, real browser access, cloud access or paid calls were performed. This evidence file is the only write by this audit. No `suppressHydrationWarning` was added.

## OBSERVED — current source

- `apps/web/app/layout.tsx` renders `<html lang="en"><body>{children}</body></html>` without a theme initializer or browser-dependent attribute.
- `apps/web/app/application-shell.tsx` derives its shell markup from props. Its theme button is `ThemeControl`.
- `apps/web/app/theme-control.tsx:14` starts with the fixed `system` state. Saved local theme and system color preference are read from `useEffect`; `applyTheme` subsequently sets `document.documentElement.dataset.theme`.
- `apps/web/app/projects/[projectId]/mockup-composition-preferences.ts:259` initializes preferences from supplied defaults; local storage restoration runs in an effect.
- `apps/web/app/projects/[projectId]/mockup-text-lines.tsx:329` initializes lines to `[]`; local storage restoration runs in an effect.
- `apps/web/app/projects/[projectId]/mockups/new/mockup-editor.tsx:1988` initializes `workspace` to `null`. Its photo canvas and Composition are conditional on the later `READY` workspace. The `derivedTextArtworkIds` lazy initializer does read local storage, but those artwork hints are not rendered in the initial loading shell.
- `apps/web/app/projects/[projectId]/mockups/new/cleanup-controls.tsx:1583` initializes placements to `{}` and dimensions to `null`; saved placements and dimensions are restored in layout effects. This canvas is mounted after the workspace read on the current page.

## OBSERVED — ThemeControl initial markup comparison

Executed from `/Users/chenzhijiang/Documents/ChatGPT/totti`. The actual source was transpiled in memory with the repository TypeScript dependency and rendered with the repository React 19 dependency. No temporary source or test file was created.

Exact command:

```sh
node <<'NODE'
const fs = require('node:fs');
const ts = require('typescript');
const React = require('./apps/web/node_modules/react');
const { renderToString } = require('./apps/web/node_modules/react-dom/server');
const source = fs.readFileSync('apps/web/app/theme-control.tsx', 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const instance = { exports: {} };
new Function('require', 'module', 'exports', compiled)((id) => id === 'react' ? React : id === 'react/jsx-runtime' ? require('./apps/web/node_modules/react/jsx-runtime') : require(id), instance, instance.exports);
const first = () => renderToString(React.createElement(instance.exports.ThemeControl));
delete global.window;
const server = first();
global.window = { localStorage: { getItem: () => 'dark' }, matchMedia: () => ({ matches: true }) };
const darkSavedFirst = first();
global.window = { localStorage: { getItem: () => 'light' }, matchMedia: () => ({ matches: false }) };
const lightSavedFirst = first();
console.log(JSON.stringify({ sameInitialMarkup: server === darkSavedFirst && server === lightSavedFirst, server, darkSavedFirst, lightSavedFirst }));
delete global.window;
NODE
```

Exit status: **0**.

Output:

```json
{"sameInitialMarkup":true,"server":"<button class=\"icon-button theme-control\" type=\"button\" aria-label=\"System theme. Change theme\" title=\"System theme\"><span aria-hidden=\"true\">◐</span></button>","darkSavedFirst":"<button class=\"icon-button theme-control\" type=\"button\" aria-label=\"System theme. Change theme\" title=\"System theme\"><span aria-hidden=\"true\">◐</span></button>","lightSavedFirst":"<button class=\"icon-button theme-control\" type=\"button\" aria-label=\"System theme. Change theme\" title=\"System theme\"><span aria-hidden=\"true\">◐</span></button>"}
```

This comparison exercises initial component output with three different browser-global environments. It does **not** execute passive effects, `hydrateRoot`, an actual browser or the complete Next.js page, and is not a claim that the reported hydration warning has been resolved.

## INFERRED — interpretation and remaining boundary

- The examined theme and local draft restoration paths do not establish a stable SSR/initial-render mismatch on the current Mockup loading page. Saved theme or Composition local storage alone should not be asserted as the cause without the warning's element and attribute diff.
- A browser extension, another component, or a development reload could still be involved; none was observed or established by this audit.
- Keep the warning visible. Suppressing it would discard the evidence needed to identify an actual mismatch.

## OUR DESIGN — smallest next verification

1. Capture the original warning's `+` / `-` attributes and component stack, then target that node.
2. If theme or local drafts remain implicated, extend an isolated routed Mockup E2E fixture: seed light/dark/system theme and photo-scoped Composition/text drafts before navigation, hold the workspace response until hydration finishes, and capture hydration console errors. Then release the response and verify the expected restored values.
3. Do not equate the initial markup comparison above with successful browser hydration. Record an actual failing check before applying a source fix, and rerun that check on the resulting diff.
