# Playwright reuse of the existing Chrome login

## Result

- **OBSERVED**: The installed Chrome is version `155.0.8059.85`, and its active profile is locked by the already running browser.
- **OBSERVED**: Copying only the active profile's minimum files and launching Chrome with Playwright defaults returns HTTP `401`. Playwright adds `--use-mock-keychain` and `--password-store=basic`, so Chrome cannot decrypt cookies created with macOS Keychain.
- **OBSERVED**: Launching the copied profile after removing those two defaults and adding `--password-store=keychain` returned HTTP `200` from `http://localhost:3000/api/projects/11/mockup` while the user's normal Chrome remained open.
- **INFERRED**: Attaching Playwright directly to the already running Chrome is unavailable because that browser was not started with a DevTools endpoint. Chrome 155 also requires a non-default user-data directory for remote debugging, so copying a minimal profile is the shorter path.

## Safe runner

[`run-real-cleanup-with-chrome-auth.mjs`](./run-real-cleanup-with-chrome-auth.mjs) does the following:

1. Reads the active Chrome profile name without printing account information.
2. Copies only `Local State`, `Cookies`, optional `Cookies-journal`, `Preferences`, and `Secure Preferences` into a mode-`0700` directory under `/private/tmp`.
3. Launches that copy through installed Chrome with macOS Keychain cookie decryption.
4. Confirms the local Project API returns HTTP `200`.
5. Writes a mode-`0600` Playwright storage-state file inside the same temporary directory.
6. Runs the existing real Cleanup spec with that file.
7. Deletes the copied profile and storage-state file in `finally`, including failed runs.

The runner never prints cookie names, values, access tokens, passwords, or verification codes. It does not stop or change the user's normal Chrome process.

## Command

This journey can create three paid Gemini image edits. Set the same Sign / Photo A / Photo B identifiers required by the existing spec:

```sh
E2E_BASE_URL=http://localhost:3000 \
RUN_CLEANUP_E2E=I_AM_THE_PRODUCT_OWNER \
CLEANUP_E2E_PROJECT_ID=11 \
CLEANUP_E2E_SIGN_ID=SIGN_ID \
CLEANUP_E2E_PHOTO_A_ID=PHOTO_WITH_SIGN_ID \
CLEANUP_E2E_PHOTO_B_ID=SECOND_PHOTO_OF_SAME_SIGN \
node .scratch/cleanup-sign-removal/run-real-cleanup-with-chrome-auth.mjs
```

Extra CLI arguments are passed to Playwright without a shell. For a no-side-effect runner check:

```sh
node .scratch/cleanup-sign-removal/run-real-cleanup-with-chrome-auth.mjs --list
```

The existing spec still requires two readable photos under the same Sign. The runner only solves authenticated browser reuse; it does not create or alter production data.
