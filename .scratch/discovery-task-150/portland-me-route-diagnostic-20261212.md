# Portland Maine route diagnostic — 2026-12-12

OBSERVED: **the existing local proxy accepted TCP and CONNECT, but no final source HTTP response was received.** The single authorized `https://css.portlandmaine.gov/robots.txt` GET ended with curl35 `TLS_ERROR_SYSCALL`, 0 bytes in5.084146 seconds. The package stopped immediately; no entry, search, contact or alternate-route request followed.

## Local route and final source result

| Check                                          | Result                                                     | Meaning                                                                                                                          |
| ---------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Initial sandboxed TCP connect to127.0.0.1:7897 | PermissionError                                            | Network sandbox refused the check; this does not prove that the port was closed.                                                 |
| Authorized TCP connect to127.0.0.1:7897        | Connected                                                  | Existing mixed proxy port accepted a connection; no configuration or credentials read.                                           |
| Authorized proxy HTTPS GET                     | Proxy CONNECT200                                           | Only the proxy tunnel response; **not** source HTTP200.                                                                          |
| Source TLS/HTTP                                | curl35, SSL_ERROR_SYSCALL, final HTTP status null, 0 bytes | No completed source TLS/HTTP response or robots policy. `ssl_verify_result=0` is not success evidence when the handshake failed. |

Both earlier Python checks in [the unchanged source package](./portland-me-source-20261212.json) already explicitly set the same7897 proxy environment and used `urllib.request.getproxies()`. This diagnostic therefore does not provide a no-proxy/direct comparison. It distinguishes reachable local proxy/tunnel from unavailable final source TLS; it cannot identify whether the interruption occurred on proxy outbound routing or source-side TLS. It makes no website-down, robots-denial or integration claim.

## Exact authorized scope

Only the registered CSS robots URL was requested, using the same `SignFlow-public-source-review/1.0` User-Agent, normal verified TLS,15-second/100KB limit and no redirects. Proxy selection was scoped to this single process/request. Curl configuration loading was disabled to exclude unreviewed credentials, redirect, User-Agent or weakened-TLS options. No global mode, node, DNS, certificate, TLS strength or User-Agent setting changed. No previously denied403/429/login origin was touched.

The conditional four additional requests were not used because the source returned neither200 nor404. Apply/Received date, storefront rows, original roles, phone/email, Contacts and attachments remain NOT_RUN. Counts are null, not zero. No source version/recipe/activation, cloud/DB/Auth/Git/UI/shared-code/old-evidence write, paid call or outreach occurred.

## Evidence and remaining gate

The private directory `private/discovery-contact-review-20261205/portland-me-route-diagnostic-20261212/` is0700 and files0600. It contains the two distinct local-port observations, exact request UTC/CONNECT/final HTTP metadata, curl diagnostic stderr and captured response bytes. The captured file is empty; its SHA256 labels captured bytes only. `sourceRawHash` is null and `sourceResponseComplete=false`, so an empty hash cannot be mistaken for source-content proof. No headers/cookies, proxy credentials or PII were captured.

Owner root / network-source access owner. Impact: localproxy reachability is known, while actual Portland application/contact access remains unavailable. Release requires separately authorized normal source TLS recovery plus readable robots/terms/public UI and real application records. This package is stopped and will not try another route.

[Safe JSON](./portland-me-route-diagnostic-20261212.json), [single-request helper](./portland-me-route-diagnostic-20261212.read.py), [offline verifier](./portland-me-route-diagnostic-20261212.verify.py). Verification command/results are appended below. This read-only diagnostic changes no visible UI; Vuely/five-viewport gates are not applicable. It does not complete task150.

OBSERVED verification: `PYTHONDONTWRITEBYTECODE=1 python3 .scratch/discovery-task-150/portland-me-route-diagnostic-20261212.verify.py` → **exit0/PASS**. The source diagnostic wrapper exited0 after preserving curl35; wrapper success is not source success. Final Prettier and scoped whitespace checks passed. No additional HTTP request was made.
