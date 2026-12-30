(() => {
  "use strict";

  const measurement = document.currentScript?.dataset.measurementId || "";
  const choice = "sf_analytics_consent";
  const firstTouch = "sf_seo_first_touch";
  const lifetime = 30 * 24 * 3600;
  const path = location.pathname;
  const origin = "https://signflow.cn";
  const canonical = origin + path;
  // Native checkboxes work before the Next bundle arrives. Listen to the
  // actual final check once, without reconstructing prior actions on mount.
  if (path === "/tools/site-survey-checklist") {
    document.addEventListener("change", (e) => {
      const box = e.target;
      if (
        box instanceof HTMLInputElement &&
        box.matches('input[type="checkbox"]:checked') &&
        box.form?.hasAttribute("data-survey-checklist") &&
        !box.form.querySelector('input[type="checkbox"]:not(:checked)')
      ) {
        document.dispatchEvent(new CustomEvent("signflow:tool-complete"));
      }
    });
  }
  const referrals = {
    linkedin: ["linkedin.com", "lnkd.in"],
    youtube: ["youtube.com", "youtu.be"],
    facebook: ["facebook.com", "fb.com"],
    instagram: ["instagram.com"],
    g2: ["g2.com"],
    capterra: ["capterra.com"],
    producthunt: ["producthunt.com"],
    saashub: ["saashub.com"],
    softwareadvice: ["softwareadvice.com"],
    cubbie: ["cubbie.com"],
    liststartup: ["liststartup.in"],
    leapdradar: ["leapdradar.com", "buildradar.leapd.ai"],
    portfolio: ["aleczaitz.com"],
    industry: [
      "signsofthetimes.com",
      "wideformatimpressions.com",
      "whattheythink.com",
      "signexpo.org",
      "signs.org",
    ],
  };

  function read(name) {
    try {
      return document.cookie
        .split(/;\s*/)
        .find((s) => s.startsWith(name + "="))
        ?.slice(name.length + 1);
    } catch {
      return undefined;
    }
  }

  function write(name, value) {
    try {
      const secure = location.protocol === "https:" ? "; Secure" : "";
      document.cookie =
        name +
        "=" +
        value +
        "; Path=/; SameSite=Lax; Max-Age=" +
        (value ? lifetime : 0) +
        secure;
    } catch {
      // A browser blocking cookies must never be interpreted as opting in.
    }
  }

  function approvedPartner(params) {
    // Some apps strip the referrer. Accept only an exact, approved source and
    // medium pair. Never store the raw URL, campaign name or click identifiers.
    const partner = params.get("utm_source");
    if (
      partner &&
      Object.hasOwn(referrals, partner) &&
      [...params].length === 2 &&
      params.get("utm_medium") === campaign(partner).campaign_medium
    ) {
      return partner;
    }
    return null;
  }

  function publicAnchor() {
    const hash = location.hash;
    if (!hash) return true;
    if (path === "/")
      return /^#(main|features|benefits|pricing|resources|faq|discover|survey|mockups|proposals|contact)$/.test(
        hash,
      );
    if (hash === "#content") return true;
    if (path === "/guides")
      return /^#(sales|survey|design|permits|specs|quotes)$/.test(hash);
    return /^\/(guides|solutions)\//.test(path) && /^#part-[1-9]$/.test(hash);
  }

  function source() {
    const params = new URLSearchParams(location.search);
    const partner = approvedPartner(params);
    if (partner) return partner;
    // Never infer organic traffic from an ad click or a campaign parameter.
    if (
      [...params.keys()].some((key) =>
        /^(utm_|gclid$|gbraid$|wbraid$|msclkid$|fbclid$|dclid$|gad_)/i.test(
          key,
        ),
      )
    )
      return "other";
    if (!document.referrer) return "direct";
    try {
      const referrer = new URL(document.referrer);
      if (
        referrer.origin === location.origin ||
        !/^https?:$/.test(referrer.protocol)
      )
        return "unknown";
      switch (referrer.hostname.replace(/^www\./, "")) {
        case "google.com":
          return "google";
        case "bing.com":
          return "bing";
        case "duckduckgo.com":
          return "duckduckgo";
        case "search.yahoo.com":
          return "yahoo";
      }
      for (const [channel, domains] of Object.entries(referrals)) {
        if (
          domains.some(
            (domain) =>
              referrer.hostname === domain ||
              referrer.hostname.endsWith("." + domain),
          )
        )
          return channel;
      }
      return "other";
    } catch {
      return "unknown";
    }
  }

  function campaign(channel) {
    if (["google", "bing", "duckduckgo", "yahoo"].includes(channel))
      return { campaign_source: channel, campaign_medium: "organic" };
    if (!Object.hasOwn(referrals, channel)) return {};
    const social = ["linkedin", "youtube", "facebook", "instagram"].includes(
      channel,
    );
    return {
      campaign_source: channel,
      campaign_medium: social ? "social" : "referral",
    };
  }

  function start() {
    const privacy = path === "/privacy";
    const marketing =
      (path === "/" ||
        /^\/(solutions|tools|guides)(\/[a-z0-9-]+)?$/.test(path)) &&
      document.querySelector('link[rel="canonical"]')?.href === canonical;
    if ((!marketing && !privacy) || document.getElementById("sf-cookie-bar"))
      return;

    const bar = document.createElement("aside");
    bar.id = "sf-cookie-bar";
    bar.hidden = true;
    bar.setAttribute("aria-label", "Cookie settings");
    bar.innerHTML =
      '<p>Can we use analytics cookies to learn which pages lead to trials and purchases? <a href="/privacy#cookie-settings">Privacy policy</a></p>' +
      '<div><button type="button" value="denied">Reject</button><button type="button" value="granted">Accept</button></div>';
    const notice = document.createElement("span");
    notice.setAttribute("role", "status");
    bar.querySelector?.("p")?.append(notice);
    const space = document.createElement("div");
    space.id = "sf-cookie-space";
    space.setAttribute("aria-hidden", "true");
    document.body.append(space, bar);
    function reserveSpace() {
      const size = bar.hidden ? "" : bar.offsetHeight + 36 + "px";
      space.style.height = size;
      document.documentElement.style.setProperty("--sf-cookie-space", size);
    }
    new ResizeObserver(reserveSpace).observe(bar);
    let opener;
    let decision = 0;
    function open(button) {
      notice.textContent = "";
      opener = button;
      bar.hidden = false;
      reserveSpace();
      if (button) bar.querySelector("button").focus({ preventScroll: true });
    }
    function close() {
      decision++;
      bar.hidden = true;
      reserveSpace();
      opener?.focus({ preventScroll: true });
      opener = undefined;
    }

    // Only the three explicit events below are submitted. Leave enhanced
    // measurement off in the GA4 stream as well. Only known navigation anchors
    // and exact partner tags are safe, and neither goes in the event URL.
    const allowTag =
      marketing &&
      location.origin === origin &&
      /^G-[A-Z0-9]{6,20}$/.test(measurement);
    const off = "ga-disable-" + measurement;
    let active = false;
    let loader;
    let ready = false;
    let configured = false;

    function eligible() {
      return (
        active &&
        allowTag &&
        location.pathname === path &&
        (!location.search ||
          approvedPartner(new URLSearchParams(location.search))) &&
        publicAnchor() &&
        read(choice) === "granted"
      );
    }
    function tag() {
      window.dataLayer.push(arguments);
    }
    function consent(action, status) {
      tag("consent", action, {
        analytics_storage: status,
        ad_storage: "denied",
        ad_user_data: "denied",
        ad_personalization: "denied",
      });
    }
    function event(name) {
      if (!configured || !eligible()) return;
      tag("event", name, {
        send_to: measurement,
        page_location: canonical,
        page_referrer: "",
        page_title: path,
      });
    }
    function enable() {
      if (!marketing || active || read(choice) !== "granted") return;
      const channel = source();
      if (!read(firstTouch)) {
        write(
          firstTouch,
          encodeURIComponent(
            JSON.stringify({
              path,
              source: channel,
              at: new Date().toISOString(),
            }),
          ),
        );
      }
      active = true;
      if (!eligible()) return;
      window[off] = false;
      if (ready) return activateTag();
      if (loader) return;
      window.dataLayer = window.dataLayer || [];
      consent("default", "denied");
      loader = document.createElement("script");
      loader.referrerPolicy = "no-referrer";
      loader.async = true;
      loader.src = "https://www.googletagmanager.com/gtag/js?id=" + measurement;
      loader.onload = () => {
        ready = true;
        activateTag();
      };
      document.head.append(loader);
    }
    // Don't queue page views or interactions while the network is pending.
    // Consent or the URL may already have changed by the time the tag arrives.
    function activateTag() {
      if (!eligible()) {
        window[off] = true;
        return;
      }
      consent("update", "granted");
      if (!configured) {
        tag("js", new Date());
        tag("config", measurement, {
          send_page_view: false,
          allow_google_signals: false,
          allow_ad_personalization_signals: false,
          cookie_domain: "none",
          cookie_expires: lifetime,
          cookie_update: false,
          page_location: canonical,
          page_referrer: "",
          page_title: path,
          ...campaign(source()),
        });
        configured = true;
      }
      event("page_view");
    }
    function disable() {
      if (loader && active) {
        window[off] = true;
        consent("update", "denied");
      }
      active = false;
      if (read(firstTouch)) write(firstTouch, "");
      if (read("_ga")) write("_ga", "");
      const streamCookie = "_ga_" + measurement.slice(2);
      if (allowTag || privacy) {
        if (read(streamCookie)) write(streamCookie, "");
      }
    }
    function withdraw() {
      if (read("sf_seo_linked") !== "1") return;
      // The server owns the link marker and clears it only after success.
      // An interrupted request can therefore be retried on the next visit.
      return fetch("/api/seo/withdraw", {
        method: "POST",
        credentials: "same-origin",
        keepalive: true,
        referrerPolicy: "origin",
      }).catch(() => {});
    }
    const changes =
      typeof BroadcastChannel === "function"
        ? new BroadcastChannel("sf-consent")
        : null;
    function refresh() {
      const value = read(choice);
      if (value !== "granted") disable();
      if (value === "granted" || value === "denied") close();
      else if (marketing) open();
    }
    changes?.addEventListener("message", refresh);
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) refresh();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && read(choice) !== "granted") disable();
    });
    bar.addEventListener("click", async (e) => {
      const button = e.target.closest("button");
      if (!button) return;
      const next = button.value;
      const before = read(choice);
      const current = ++decision;
      if (
        next === "granted" &&
        before === "denied" &&
        read("sf_seo_linked") === "1"
      ) {
        // Preserve the earlier opt-out until the server clears the old link.
        await withdraw();
        if (current !== decision || read(choice) !== "denied") return;
        if (read("sf_seo_linked") === "1") {
          notice.textContent =
            " Analytics are off. We couldn’t remove the previous link yet. Try again later.";
          return;
        }
      }
      write(choice, next);
      if (next === "granted") enable();
      else {
        disable();
        if (before === "granted" && read(choice) === "denied") withdraw();
      }
      close();
      changes?.postMessage("changed");
    });
    document.addEventListener("click", (e) => {
      const settings = e.target.closest("[data-cookie-settings]");
      if (settings) {
        e.preventDefault();
        open(settings);
        return;
      }
      const anchor = e.target.closest("a[href]");
      if (
        anchor?.origin === location.origin &&
        anchor.pathname === "/free-trial"
      )
        event("free_trial_click");
    });
    document.addEventListener("signflow:tool-complete", () => {
      if (path.startsWith("/tools/")) event("tool_complete");
    });
    bar.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && opener) close();
    });
    refresh();
    if (read(choice) === "denied") withdraw();
    else if (read(choice) === "granted") enable();
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
})();
