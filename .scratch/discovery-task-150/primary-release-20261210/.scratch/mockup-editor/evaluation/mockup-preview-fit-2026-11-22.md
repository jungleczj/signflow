# Mockup preview image fitting

**Status:** IN_REVIEW  
**Owner:** Codex  
**Scope:** Project overview Sign mockup preview figures.

## Contract

- **OUR DESIGN:** Every Project overview Mockup preview uses a consistent 16:9 card frame. The full source image is scaled with `object-fit: contain`, preserving its aspect ratio without cropping. Different source ratios use the existing card background as letterboxing.
- Survey photo previews and unrelated cards keep their existing image treatment.

## Evidence

- **OBSERVED:** In the local SignFlow Project 11 browser, the landscape Sign 1 preview and portrait Sign 4 preview were both shown completely within the same 16:9 card frame. The Sign 4 sign and building edges remained visible; the portrait image was letterboxed horizontally instead of clipped.
- **OBSERVED:** The desktop screenshot of Sign 4 showed the full portrait composition in the card. This matches the user-provided Screenshot 2's complete preview intent.
- **INFERRED:** A fixed card frame prevents square and portrait outputs from making card heights vary while preserving all generated image pixels.

## Verification

- `git diff --check` passed for the scoped CSS change.
- Project overview responsive overflow Playwright check was attempted but Chromium launch failed under the macOS sandbox (`bootstrap_check_in ... Permission denied`, exit 1). The local Chrome browser visually verified landscape and portrait outputs at desktop width; mobile viewport and console-error checks remain outstanding.

## Remaining gate

The desktop preview framing is verified. Full UI-stage sign-off remains IN_REVIEW pending five viewport and console checks in a permitted browser harness.
