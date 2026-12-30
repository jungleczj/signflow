import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { getPaddleEnvironment } from "../src/lib/billing/paddle-runtime";
import {
  formatDisplayPrice,
  loadPlanPrices,
} from "../src/lib/billing/plan-catalog";

import { injectLegalLinks } from "./landing-legal-links";
import { injectSeoHead } from "./landing-seo";
import { injectConsent } from "./marketing-consent";

export const dynamic = "force-dynamic";

/**
 * Serve the Product Owner-approved landing page at the application's canonical
 * root. The source remains the accepted landing artifact; this route only makes
 * its relative assets and app entry links work inside the running Next server,
 * and wires the frozen pricing CTAs to the server-created Paddle checkout flow.
 */
export async function GET() {
  const landingPath = join(process.cwd(), "public", "landing", "index.html");
  const acceptedLanding = await readFile(landingPath, "utf8");
  // Display prices are server-owned: read the plan catalog and inject the
  // values into the frozen artifact. A browser-only DOM edit changes nothing
  // server-side, and checkout never trusts a client-supplied price.
  const planPrices = await loadPlanPrices();
  const environment = await getPaddleEnvironment();
  const landingWithLinks = injectLegalLinks(
    injectSeoHead(
      integratePricingCheckout(
        environment,
        injectCatalogPrices(
          acceptedLanding
            .replaceAll('src="assets/', 'src="/landing/assets/')
            .replaceAll(
              'href="http://127.0.0.1:3018/opportunities"',
              'href="/opportunities"',
            ),
          planPrices,
        ),
      ),
    ),
  );
  const serverIntegratedLanding = injectConsent(landingWithLinks);

  return new Response(serverIntegratedLanding, {
    headers: {
      "Cache-Control": "no-store",
      "Content-Type": "text/html; charset=utf-8",
    },
  });
}

function checkoutButton(plan: string, className: string): string {
  return `<button class="${className}" type="button" data-checkout-plan="${plan}">Get started</button>`;
}

/**
 * Replace only the price tokens inside each plan card, leaving the frozen
 * artifact's layout, copy, data attributes and toggle script untouched. Values
 * come from the server-side catalog; the visible text defaults to the monthly
 * price exactly as accepted.
 */
function injectCatalogPrices(
  html: string,
  plans: Awaited<ReturnType<typeof loadPlanPrices>>,
): string {
  let result = html;
  for (const plan of ["starter", "growth", "scale"] as const) {
    const monthly = formatDisplayPrice(plans[plan].displayMonthlyCents);
    const annual = formatDisplayPrice(plans[plan].displayAnnualCents);
    // Match the single/span price element that follows this plan's <h3>, up to
    // the /mo label. Both the single-line and the wrapped artifact forms match.
    // Capture the whitespace between the two data attributes so the frozen
    // artifact's line breaks are preserved byte-for-byte when values match.
    const planPricePattern = new RegExp(
      `(<h3>${plan[0].toUpperCase()}${plan.slice(1)}</h3>\\s*<div class="price-line">\\s*<span\\s+class="price-value"\\s+data-monthly=")[^"]*(")(\\s+)data-annual="[^"]*"(\\s*>)[^<]*(</span)`,
      "i",
    );
    result = result.replace(
      planPricePattern,
      (_match, p1: string, p2: string, gap: string, p4: string, p5: string) =>
        `${p1}${monthly}${p2}${gap}data-annual="${annual}"${p4}${monthly}${p5}`,
    );
  }
  return result;
}

/**
 * The landing artifact is byte-frozen, so checkout wiring is applied to the
 * served HTML only. No credential is interpolated here: the browser calls the
 * server-created checkout-intent endpoint for every plan.
 */
function integratePricingCheckout(
  environment: Awaited<ReturnType<typeof getPaddleEnvironment>>,
  html: string,
): string {
  const withButtons = html
    .replace(
      /(<h3>Starter<\/h3>[\s\S]*?)<a class="button dark small" href="#contact">Get started<\/a>/,
      (_match, prefix: string) =>
        prefix + checkoutButton("starter", "button dark small"),
    )
    .replace(
      /(<h3>Growth<\/h3>[\s\S]*?)<a class="button small" href="#contact">Get started<\/a>/,
      (_match, prefix: string) =>
        prefix + checkoutButton("growth", "button small"),
    )
    .replace(
      /(<h3>Scale<\/h3>[\s\S]*?)<a class="button dark small" href="#contact">Get started<\/a>/,
      (_match, prefix: string) =>
        prefix + checkoutButton("scale", "button dark small"),
    )
    .replace(
      '</div>\n        </div>\n      </section>\n\n      <section class="roi">',
      `</div>
          <p class="checkout-status" data-checkout-status role="status" aria-live="polite"></p>
        </div>
      </section>

      <section class="roi">`,
    );

  const withStyles = withButtons.replace(
    "      .roi {",
    `      .pricing-card button.button { font-family: inherit; }
      .button[disabled] { opacity: 0.6; cursor: wait; transform: none; }
      .checkout-status {
        min-height: 18px;
        margin: 14px 0 0;
        color: var(--muted);
        font-size: 12px;
        text-align: center;
      }

      .roi {`,
  );

  return withStyles.replace(
    "  </body>",
    `  ${CHECKOUT_SCRIPT}\n  ${priceRealtimeScript(environment)}\n  </body>`,
  );
}

/**
 * The frozen artifact stays byte-identical: this script is injected at serve
 * time and only rewrites the existing price nodes when the database broadcasts
 * a verified Paddle catalog change. Price IDs are mirrored into dataset
 * attributes without changing the visible composition.
 */
function priceRealtimeScript(
  environment: Awaited<ReturnType<typeof getPaddleEnvironment>>,
): string {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return "";

  return `<script>
      (function () {
        var supabaseUrl = ${JSON.stringify(url)};
        var supabaseKey = ${JSON.stringify(key)};
        var expectedEnvironment = ${JSON.stringify(environment)};

        function formatCents(cents) {
          return "$" + (Number(cents) / 100).toLocaleString("en-US");
        }

        function applyPlans(plans) {
          if (!plans || typeof plans !== "object") return;
          var annualButton = document.getElementById("billing-annual");
          var useAnnual = !!(
            annualButton && annualButton.getAttribute("aria-pressed") === "true"
          );
          document.querySelectorAll(".pricing-card").forEach(function (card) {
            var heading = card.querySelector("h3");
            var node = card.querySelector(".price-value");
            if (!heading || !node) return;
            var planKey = (heading.textContent || "").trim().toLowerCase();
            var projected = plans[planKey];
            if (!projected) return;
            if (typeof projected.monthlyCents === "number")
              node.setAttribute("data-monthly", formatCents(projected.monthlyCents));
            if (typeof projected.annualCents === "number")
              node.setAttribute("data-annual", formatCents(projected.annualCents));
            if (typeof projected.monthlyPriceId === "string")
              node.setAttribute("data-monthly-price-id", projected.monthlyPriceId);
            if (typeof projected.annualPriceId === "string")
              node.setAttribute("data-annual-price-id", projected.annualPriceId);
            node.textContent = useAnnual
              ? node.getAttribute("data-annual") || node.textContent
              : node.getAttribute("data-monthly") || node.textContent;
          });
        }

        function start() {
          if (!window.supabase || !window.supabase.createClient) return;
          var client = window.supabase.createClient(supabaseUrl, supabaseKey);
          client
            .channel("signflow_plan_prices", { config: { private: false } })
            .on("broadcast", { event: "prices_updated" }, function (message) {
              var payload = message && message.payload ? message.payload : {};
              if (payload.environment !== expectedEnvironment) return;
              applyPlans(payload.plans);
            })
            .on("broadcast", { event: "environment_updated" }, function (message) {
              var payload = message && message.payload ? message.payload : {};
              if (
                payload.environment === "sandbox" ||
                payload.environment === "live"
              )
                expectedEnvironment = payload.environment;
              // A provider switch ships the current price snapshot in this
              // same event. Repaint immediately instead of waiting for an
              // unrelated billing_plans change; applyPlans is idempotent.
              if (payload.plans) applyPlans(payload.plans);
            })
            .subscribe();
        }

        var script = document.createElement("script");
        script.src =
          "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js";
        script.onload = start;
        document.head.appendChild(script);
      })();
    </script>`;
}

const CHECKOUT_SCRIPT = `<script>
      (function () {
        var status = document.querySelector("[data-checkout-status]");
        var buttons = Array.prototype.slice.call(
          document.querySelectorAll("[data-checkout-plan]"),
        );
        var paddleScript = "https://cdn.paddle.com/paddle/v2/paddle.js";
        var paddlePromise = null;

        function loadPaddle() {
          if (window.Paddle) return Promise.resolve(window.Paddle);
          if (paddlePromise) return paddlePromise;
          paddlePromise = new Promise(function (resolve, reject) {
            var script = document.createElement("script");
            script.src = paddleScript;
            script.async = true;
            script.onload = function () {
              window.Paddle ? resolve(window.Paddle) : reject(new Error("PADDLE_LOAD_FAILED"));
            };
            script.onerror = function () { reject(new Error("PADDLE_LOAD_FAILED")); };
            document.head.appendChild(script);
          }).catch(function (error) {
            paddlePromise = null;
            throw error;
          });
          return paddlePromise;
        }

        function setStatus(message) {
          if (status) status.textContent = message;
        }

        function checkoutDestination(plan) {
          var next = readSafeReturn();
          var dest = "/?checkout=" + encodeURIComponent(plan);
          if (next) dest += "&next=" + encodeURIComponent(next);
          return dest + "#pricing";
        }

        // Mark the post-payment return so the app keeps re-reading entitlements
        // until Paddle's webhook has projected the payment. Without this the
        // first read can race the webhook and leave paid features locked.
        function withRefreshMarker(path) {
          var target = new URL(path, window.location.origin);
          target.searchParams.set("billing_refresh", "1");
          return target.pathname + target.search + target.hash;
        }

        // Only same-origin internal paths may be used as post-payment return
        // targets. Absolute / protocol-relative URLs are rejected so this
        // cannot become an open redirect.
        function readSafeReturn() {
          var raw = new URLSearchParams(window.location.search).get("next");
          if (!raw || raw.charAt(0) !== "/" || raw.indexOf("//") === 0) return null;
          // Avoid regex escapes inside this template literal: a single hex
          // escape is consumed at build time and ships an invalid regex to
          // the browser, aborting the whole checkout script. Compare char
          // codes instead; String.fromCharCode(92) is the backslash.
          if (
            raw.split("").some(function (c) {
              return c.charCodeAt(0) < 32 || c === String.fromCharCode(92);
            })
          )
            return null;
          try {
            var parsed = new URL(raw, window.location.origin);
            if (parsed.origin !== window.location.origin) return null;
            return parsed.pathname + parsed.search + parsed.hash;
          } catch (error) {
            return null;
          }
        }

        function readAutoAttempt() {
          try {
            return window.sessionStorage.getItem("signflow_auto_checkout_attempted");
          } catch (error) {
            return null;
          }
        }

        function writeAutoAttempt(plan) {
          try {
            window.sessionStorage.setItem("signflow_auto_checkout_attempted", plan);
          } catch (error) {
            // Private browsing can disable storage; checkout still works.
          }
        }

        function clearAutoAttempt() {
          try {
            window.sessionStorage.removeItem("signflow_auto_checkout_attempted");
          } catch (error) {
            // Nothing to clear when storage is unavailable.
          }
        }

        function currentBillingInterval() {
          var annualButton = document.getElementById("billing-annual");
          return annualButton && annualButton.getAttribute("aria-pressed") === "true"
            ? "year"
            : "month";
        }

        function startCheckout(plan, button) {
          setStatus("");
          button.disabled = true;
          fetch("/api/billing/checkout-intent", {
            method: "POST",
            headers: { "content-type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({
              plan: plan,
              billingInterval: currentBillingInterval(),
            }),
          })
            .then(function (response) {
              if (response.status === 401) {
                window.location.href = "/login?next=" + encodeURIComponent(checkoutDestination(plan));
                return null;
              }
              if (response.status === 403) {
                window.location.href = "/onboarding?next=" + encodeURIComponent(checkoutDestination(plan));
                return null;
              }
              return response.json().then(function (body) {
                if (!response.ok) throw new Error(body.code || "CHECKOUT_INTENT_FAILED");
                return body;
              });
            })
            .then(function (intent) {
              if (!intent) return;
              clearAutoAttempt();
              setStatus("Opening secure checkout…");
              if (intent.provider === "creem") {
                if (typeof intent.checkoutUrl !== "string")
                  throw new Error("CREEM_CHECKOUT_URL_MISSING");
                window.location.assign(intent.checkoutUrl);
                setStatus("Checkout opened in a secure Creem window.");
                return;
              }
              return loadPaddle().then(function (paddle) {
                // Paddle.js accepts only "sandbox" and "production". The
                // server reports our internal "live" label, which Paddle.js
                // cannot resolve; map it before initialization.
                paddle.Environment.set(
                  intent.environment === "live" ? "production" : "sandbox",
                );
                paddle.Initialize({
                  token: intent.clientToken,
                  eventCallback: function (event) {
                    // Paddle emits checkout.completed on successful payment.
                    // Return to the page the buyer came from (safe, same-origin
                    // next param); otherwise fall back to discovery.
                    if (event && event.name === "checkout.completed") {
                      window.location.assign(
                        withRefreshMarker(readSafeReturn() || "/opportunities"),
                      );
                    }
                  },
                });
                paddle.Checkout.open({
                  items: [{ priceId: intent.priceId, quantity: 1 }],
                  // Only the opaque server-created reference crosses the
                  // checkout boundary; tenant values never come from here.
                  customData: { checkoutRef: intent.checkoutRef },
                  settings: { displayMode: "overlay" },
                });
                setStatus("Checkout opened in a secure Paddle window.");
              });
            })
            .catch(function () {
              setStatus("Checkout is unavailable right now. Please try again.");
            })
            .finally(function () {
              button.disabled = false;
            });
        }

        buttons.forEach(function (button) {
          button.addEventListener("click", function () {
            startCheckout(button.getAttribute("data-checkout-plan"), button);
          });
        });

        var autoPlan = new URLSearchParams(window.location.search).get("checkout");
        if (autoPlan && ["starter", "growth", "scale"].indexOf(autoPlan) >= 0) {
          var autoButton = null;
          buttons.forEach(function (candidate) {
            if (candidate.getAttribute("data-checkout-plan") === autoPlan) {
              autoButton = candidate;
            }
          });
          if (autoButton) {
            var cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete("checkout");
            window.history.replaceState(
              null,
              "",
              cleanUrl.pathname + cleanUrl.search + cleanUrl.hash,
            );
            if (readAutoAttempt() === autoPlan) {
              // A previous auto-attempt already bounced through login. Do not loop.
              clearAutoAttempt();
            } else {
              writeAutoAttempt(autoPlan);
              var pricingSection = document.getElementById("pricing");
              if (pricingSection) pricingSection.scrollIntoView({ block: "start" });
              startCheckout(autoPlan, autoButton);
            }
          }
        }
      })();
    </script>`;
