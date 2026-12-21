# Illuminated-sign Cleanup prompt rollout — 2026-10-26

## Task contract

- **OUR DESIGN**: initial Cleanup sends the full current photograph to the image model and removes the identified sign assembly plus every lighting effect directly caused by that sign.
- **OUR DESIGN**: sign-caused illumination includes front light, backlight, halo, neon or LED bloom, light spill, color cast, reflected glow, specular reflection, and sign-caused shadow across their complete visible extent.
- **OUR DESIGN**: the model first identifies the complete sign-light influence field, then prefers completely unaffected reference areas outside it on the same material and physical plane. Nearby unlit or least-affected areas are only the fallback when no fully unaffected portion is visible.
- **OUR DESIGN**: reconstruction explicitly matches white balance, exposure, brightness, contrast, saturation, black and white levels, local dynamic range, reflectance and specular response, texture, noise, and sharpness, while retaining time of day, ambient light, and unrelated light sources.
- **OUR DESIGN**: before returning, the model performs a final full-frame self-check and corrects any remaining sign-related light, physical residue, or visible transition.
- **OUR DESIGN**: the three refinement goals apply the same illuminated-sign rules to the latest saved Cleanup result.

## Local evidence

- **OBSERVED**: `scripts/db/cleanup-illuminated-sign-prompt-schema-contract.test.mjs` first failed because schema 80 and its migration did not exist.
- **OBSERVED**: after adding the stricter influence-field, reference-plane, photometric-match, and final-self-check assertions, the prompt contract failed until schema 80 contained those clauses; its migration-composition assertion then remained red until the same migration was mechanically regenerated.
- **OBSERVED**: schema 80 now owns the reviewed Registry prompt change, and migration `20261026170000_cleanup_illuminated_sign_prompt.sql` is mechanically generated from that schema.
- **OBSERVED**: the migration accepts only the exact schema 79 prompt hashes or its own final prompts before updating the two Google Cleanup routes. An unexpected prompt stops with `CLEANUP_ILLUMINATED_SIGN_PROMPT_REVIEW_REQUIRED`.
- **NOT YET OBSERVED**: cloud deployment and a paid Cleanup result on Project 11 / Sign 5. Repository policy requires the Product Owner to perform cloud Supabase writes manually.

## One forward migration

From the repository root, the Product Owner runs:

```bash
npx supabase db push --linked --dry-run
```

Continue only when the reviewed pending list contains this new migration and no unexpected historical drift:

```text
20261026170000_cleanup_illuminated_sign_prompt.sql
```

Then run the forward push once:

```bash
npx supabase db push --linked
```

Do not modify migrations 75–79, which the Product Owner already reported as deployed. If the dry-run includes unexpected migrations or the push reports a prompt review error, stop and return the output; use a new forward migration for any correction.

## Read-only postcheck

Run `.scratch/cleanup-sign-removal/owner-illuminated-sign-prompt-postcheck-2026-10-26.sql` in Supabase SQL Editor. It must return exactly two routes and every boolean flag must be `true`. It returns no prompt text, image data, identity, token, or secret.

## Real acceptance

On Project 11 / Sign 5:

1. run one initial Cleanup on the original illuminated-sign photo;
2. confirm the physical sign, glow, spill, color cast, sign-created reflections, and sign-created shadows are gone across their complete visible extent;
3. compare the repaired area against a completely unaffected area outside the sign-light influence field on the same wall plane;
4. confirm white balance, exposure, brightness, contrast, saturation, black and white levels, local dynamic range, reflection behavior, texture, noise, and sharpness are coherent;
5. confirm unrelated environmental lights and time of day remain coherent;
6. confirm the full frame contains no dark patch, bright patch, desaturated patch, hue shift, halo, residue, or visible lighting boundary;
7. if refinement is needed, use each relevant dropdown goal against the latest saved result and confirm the corrected result becomes the new active Cleanup version.
