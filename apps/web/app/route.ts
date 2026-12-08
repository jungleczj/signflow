import { readFile } from "node:fs/promises";
import { join } from "node:path";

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
  const serverIntegratedLanding = integratePricingCheckout(
    acceptedLanding
      .replaceAll('src="assets/', 'src="/landing/assets/')
      .replaceAll(
        'href="http://127.0.0.1:3018/opportunities"',
        'href="/opportunities"',
      ),
  );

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
 * The landing artifact is byte-frozen, so checkout wiring is applied to the
 * served HTML only. No credential is interpolated here: the browser calls the
 * server-created checkout-intent endpoint for every plan.
 */
function integratePricingCheckout(html: string): string {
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
      "</div>\n        </div>\n      </section>\n\n      <section class=\"roi\">",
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

  return withStyles.replace("  </body>", `  ${CHECKOUT_SCRIPT}\n  </body>`);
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

        function startCheckout(plan, button) {
          setStatus("");
          button.disabled = true;
          fetch("/api/billing/checkout-intent", {
            method: "POST",
            headers: { "content-type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ plan: plan }),
          })
            .then(function (response) {
              if (response.status === 401) {
                window.location.href = "/login?next=" + encodeURIComponent("/#pricing");
                return null;
              }
              if (response.status === 403) {
                window.location.href = "/onboarding?next=" + encodeURIComponent("/#pricing");
                return null;
              }
              return response.json().then(function (body) {
                if (!response.ok) throw new Error(body.code || "CHECKOUT_INTENT_FAILED");
                return body;
              });
            })
            .then(function (intent) {
              if (!intent) return;
              setStatus("Opening secure checkout…");
              return loadPaddle().then(function (paddle) {
                paddle.Environment.set(intent.environment);
                paddle.Initialize({ token: intent.clientToken });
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
      })();
    </script>`;
