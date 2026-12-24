(function () {
  "use strict";
  const study = document.getElementById("sign-study");
  const one = (q) => study.querySelector(q),
    all = (q) => study.querySelectorAll(q);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const motion = () =>
    !reduced.matches && !document.body.hasAttribute("data-paused");
  const press = (selector, i) =>
    all(selector).forEach((button, n) =>
      button.setAttribute("aria-pressed", String(n === i)),
    );
  const isDark = () => document.documentElement.dataset.theme === "dark";
  // Swap only the photo layers. The measured SVG, carousel and controls stay mounted.
  function syncArtwork() {
    night = isDark();
    const art = {
      before: night ? "gallery-site.webp" : "gallery-site-day.webp",
      forma: night ? "gallery-lit.webp" : "gallery-day.webp",
      reference: night ? "gallery-day.webp" : "gallery-site-day.webp",
    };
    document.querySelectorAll("[data-img]").forEach((img) => {
      const attr = img instanceof SVGImageElement ? "href" : "src";
      img.setAttribute(attr, "/landing/assets/" + art[img.dataset.img]);
    });
    const reference = document.querySelector(
      '.proof-images [data-img="reference"]',
    );
    reference.alt = night
      ? "Forma Gallery sign in daylight"
      : "Gallery facade before installation";
    reference.previousElementSibling.textContent = night
      ? "02   Daylight"
      : "02   Existing facade";
    document.querySelector(
      '.proof-images [data-img="forma"]',
    ).previousElementSibling.textContent = night
      ? "01   Illuminated"
      : "01   Proposed signage";
    drawStudy("lighting");
    drawStudy("angle");
  }
  study.hidden = false;

  const tour = one("#tour"),
    initial = tour.innerHTML;
  const number = (n) => String(n).padStart(2, "0");
  const steps = [
    {
      id: "opportunity",
      name: "Opportunity discovery",
      caption:
        "Choose a city, then select a point to review a public opportunity. Confirm the scope before reaching out.",
      render: () => one("#discovery-example").innerHTML,
    },
    {
      id: "survey",
      name: "Site survey",
      caption:
        "Review the facade and mark the sign area. This sample has no reference measurement.",
      render: () => overlay(false),
    },
    {
      id: "placement",
      name: "Place & scale",
      caption:
        "Try different sizes on the proposed sign band. The slider changes visual scale only.",
      render: () => overlay(true),
    },
    {
      id: "render",
      name: "Render",
      caption:
        "Drag the divider to compare the original facade with the proposed sign.",
      render: () => initial,
    },
    {
      id: "lighting",
      name: "Day & night",
      caption:
        "Compare direct sunlight with the warm light reflected by the stone after dusk.",
      render: () => model(false),
    },
    {
      id: "angle",
      name: "Any angle",
      caption:
        "Rotate the letter model to review depth, spacing and the offset from the wall.",
      render: () => model(true),
    },
    {
      id: "details",
      name: "Sign details",
      caption:
        "Inspect how the face, light source and backing fit together. Concept section only.",
      render: () =>
        '<img class="section-art" src="/landing/assets/letter-section.svg" alt="Backlit letter section showing its metal face, LED module, backing and mounting hardware">',
    },
    {
      id: "proposal",
      name: "Proposal",
      caption:
        "Review the proposed lettering and budget before collecting both signatures.",
      render: () => '<div class="demo-slide proposal-preview"></div>',
    },
  ];
  let selected = 0,
    scale = 100,
    yaw = -32,
    offset = 0,
    night = isDark();
  const glyph =
    "M0 0H76V15H17V45H66V60H17V100H0Z M155 0A51 51 0 1 0 155 102A51 51 0 1 0 155 0Z M155 16A35 35 0 1 1 155 86A35 35 0 1 1 155 16Z M242 0H285Q321 0 321 31Q321 55 297 61L326 100H305L279 64H259V100H242Z M259 15V49H283Q304 49 304 32Q304 15 283 15Z M358 0H379L412 55L445 0H466V100H449V25L414 82H410L375 25V100H358Z M498 100L541 0H559L602 100H583L573 76H527L517 100Z M533 61H567L550 19Z";
  const letters = '<path fill-rule="evenodd" d="' + glyph + '"/>';
  const controls = (name, min, max, value, unit) =>
    '<label class="parameter">' +
    name +
    '<input aria-label="' +
    name +
    '" type="range" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    value +
    '"><output>' +
    value +
    unit +
    "</output></label>";
  function bronzePlacement() {
    const use = '<use href="#placed-letter"/>';
    const depth = Array.from(
      { length: 8 },
      (_, i) =>
        '<g transform="translate(' +
        (7 - i) +
        "," +
        (3 - i * 0.4) +
        ')" fill="url(#placed-side)">' +
        use +
        "</g>",
    ).join("");
    return (
      '<defs><g id="placed-letter">' +
      letters +
      "</g>" +
      '<filter id="bleed" x="-25%" y="-75%" width="150%" height="250%"><feGaussianBlur stdDeviation="8"/></filter><filter id="contact" x="-20%" y="-25%" width="140%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>' +
      '<linearGradient id="placed-side" x2=".16" y2="1"><stop stop-color="#ae763e"/><stop offset=".24" stop-color="#6b3715"/><stop offset=".78" stop-color="#331806"/><stop offset="1" stop-color="#bb792e"/></linearGradient>' +
      '<linearGradient id="placed-face" x2=".23" y2="1"><stop stop-color="#69371b"/><stop offset=".45" stop-color="#401f0e"/><stop offset=".95" stop-color="#291507"/></linearGradient></defs>' +
      '<g transform="translate(8 9)" filter="url(#bleed)" fill="#241404" opacity=".67">' +
      use +
      "</g>" +
      '<g class="backlight" transform="translate(7 3)" fill="#ffc474" stroke="#ffbf61" stroke-width="6" opacity=".89" filter="url(#bleed)">' +
      use +
      "</g>" +
      '<g class="backlight" transform="translate(7 3)" fill="#ffe1a2" stroke="#ffe1a2" stroke-width="1" filter="url(#contact)">' +
      use +
      "</g>" +
      depth +
      '<g fill="url(#placed-face)" stroke="#ce8a42" stroke-width=".55">' +
      use +
      "</g>"
    );
  }
  // The wall is measured in the unscaled 1672 x 941 image. All coordinates are visual only.
  // Unprojected glyph coordinates use straight segments and sampled circular/quadratic contours.
  const circlePath = (cx, cy, r) =>
    Array.from({ length: 96 }, (_, i) => [
      cx + r * Math.cos((i * Math.PI) / 48),
      cy + r * Math.sin((i * Math.PI) / 48),
    ]);
  const bezier = (x0, y0, x1, y1, x2, y2) =>
    Array.from({ length: 16 }, (_, i) => {
      const t = (i + 1) / 16,
        k = 1 - t;
      return [
        k * k * x0 + 2 * k * t * x1 + t * t * x2,
        k * k * y0 + 2 * k * t * y1 + t * t * y2,
      ];
    });
  const outlines = [
    [
      [0, 0],
      [76, 0],
      [76, 15],
      [17, 15],
      [17, 45],
      [66, 45],
      [66, 60],
      [17, 60],
      [17, 100],
      [0, 100],
    ],
    circlePath(155, 51, 51),
    circlePath(155, 51, 35),
    [
      [242, 0],
      [285, 0],
      ...bezier(285, 0, 321, 0, 321, 31),
      ...bezier(321, 31, 321, 55, 297, 61),
      [326, 100],
      [305, 100],
      [279, 64],
      [259, 64],
      [259, 100],
      [242, 100],
    ],
    [
      [259, 15],
      [259, 49],
      [283, 49],
      ...bezier(283, 49, 304, 49, 304, 32),
      ...bezier(304, 32, 304, 15, 283, 15),
    ],
    [
      [358, 0],
      [379, 0],
      [412, 55],
      [445, 0],
      [466, 0],
      [466, 100],
      [449, 100],
      [449, 25],
      [414, 82],
      [410, 82],
      [375, 25],
      [375, 100],
      [358, 100],
    ],
    [
      [498, 100],
      [541, 0],
      [559, 0],
      [602, 100],
      [583, 100],
      [573, 76],
      [527, 76],
      [517, 100],
    ],
    [
      [533, 61],
      [567, 61],
      [550, 19],
    ],
  ];
  const wallDepth = (x) => 161 + (151 * x) / 1150;
  function drawPlacement(place) {
    const s = place ? Number(scale) * 0.01 : 1;
    const far = 410,
      near = 998,
      ratio = wallDepth(far) / wallDepth(near);
    // Position covers the available safe travel toward the building corner at each scale.
    const offsetX = !place
      ? 0
      : offset > 0
        ? Number(offset) * Math.min(1, (694 - 301 - 326 * s) / 90)
        : Number(offset);
    const project = ([u, v]) => {
      const t = (301 + (u - 301) * s + offsetX) / 602;
      const x = (far * (1 - t) + near * ratio * t) / (1 - t + ratio * t);
      const y =
        775 -
        (321 * x) / 1150 +
        (0.512 + (v - 51) * 0.00318 * s) * wallDepth(x);
      return [Number(x.toFixed(3)), Number(y.toFixed(3))];
    };
    const corners = [
      [-25, -24],
      [627, -24],
      [627, 126],
      [-25, 126],
    ].map(project);
    const target = place ? "#placement" : "#survey-frame";
    one(target + " polygon").setAttribute("points", corners.join(" "));
    all(target + " circle").forEach((p, i) => {
      p.setAttribute("cx", corners[i][0]);
      p.setAttribute("cy", corners[i][1]);
    });
    if (place) {
      const d = outlines
        .map((points) => "M" + points.map(project).join("L") + "Z")
        .join(" ");
      one("#placed-letter path").setAttribute("d", d);
    }
  }
  function surveyGrid() {
    let d = "";
    for (let x = 0; x <= 1150; x += 65) {
      d +=
        "M" +
        x +
        " " +
        (775 - (321 * x) / 1150) +
        "V" +
        (936 - (170 * x) / 1150);
    }
    for (let row = 0; row <= 6; row++) {
      d += "M0 " + (775 + (161 * row) / 6) + "L1150 " + (454 + (312 * row) / 6);
    }
    return (
      '<path fill="none" stroke="white" opacity=".52" stroke-width="2" d="' +
      d +
      '"/>'
    );
  }
  function overlay(place) {
    const frame =
      '<polygon fill="#ffbd6b08" stroke="#fffc" stroke-width="1.25" stroke-dasharray="6 5" vector-effect="non-scaling-stroke"/>' +
      '<circle r="8.5" fill="#fffefa" stroke="#16273e" stroke-width="1.3" vector-effect="non-scaling-stroke"/>'.repeat(
        4,
      );
    return (
      '<div class="stage facade"><img data-img="before" alt="Travertine facade before installation"><svg viewBox="0 0 1672 941" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><g id="' +
      (place ? "placement" : "survey-frame") +
      '">' +
      (place ? bronzePlacement() : surveyGrid()) +
      frame +
      "</g></svg><span>" +
      (place ? "03" : "02") +
      " &nbsp; / &nbsp; Front elevation</span><span>Visual only</span></div>" +
      (place
        ? '<div class="params">' +
          controls("Scale", 70, 114, scale, "%") +
          controls("Position", -90, 90, offset, "") +
          "</div>"
        : "")
    );
  }
  function model(rotate) {
    if (!rotate)
      return '<div class="viewer daylight-test" role="group" aria-label="Facade lighting comparison"><img src="/landing/assets/gallery-lit.webp" class="twilight" alt="Backlit bronze channel letters at dusk"><img src="/landing/assets/gallery-day.webp" class="daylight" alt="Sunlit bronze letters with cast shadows on travertine"><div class="sun-switch"><button class="day">Day</button><button class="night">Night</button></div></div>';
    const metal = (style, n = 0) =>
      '<svg class="' +
      style +
      '" style="--depth:' +
      n +
      'cqw" viewBox="-3 -3 608 108" aria-hidden="true"><use href="#form-letter"/></svg>';
    const faces = Array.from({ length: 27 }, (_, n) =>
      metal("cut" + (n === 26 ? " front" : ""), 0.07 + n * 0.059),
    ).join("");
    return (
      '<div class="viewer" role="group" aria-label="Illustrative architectural model"><svg class="defs"><defs>' +
      '<linearGradient id="brass" x1="0" y1="0" x2=".11" y2="1"><stop stop-color="#784b31"/><stop offset=".2" stop-color="#533221"/><stop offset=".58" stop-color="#3c2112"/><stop offset="1" stop-color="#26160c"/></linearGradient>' +
      '<linearGradient id="return" x1="0" y1="0" x2=".17" y2="1"><stop stop-color="#b9793f"/><stop offset=".12" stop-color="#51280e"/><stop offset=".48" stop-color="#713919"/><stop offset=".85" stop-color="#2f1609"/><stop offset="1" stop-color="#8f4d1e"/></linearGradient><g id="form-letter">' +
      letters +
      "</g></defs></svg>" +
      '<div class="set"><div class="wall"><div class="tiles"><svg class="surface" aria-hidden="true"><defs><pattern id="stone" width="1170" height="330" patternUnits="userSpaceOnUse" viewBox="0 0 758 136" preserveAspectRatio="none"><image width="1672" height="941" transform="matrix(1 .21 0 1 -348 -790)" data-img="before"/></pattern></defs><rect width="100%" height="100%" fill="url(#stone)"/></svg><div class="illumination"></div></div><div class="word">' +
      ["shadow", "lightfall", "lightcore", "occlusion", "blocked"]
        .map((k) => metal(k))
        .join("") +
      faces +
      "</div></div></div>" +
      '<div class="film-info"><span>Forma Gallery</span><span>Viewing angle</span></div>' +
      '<div class="angle-ui">' +
      controls("Viewing angle", -65, 65, yaw, "°") +
      "</div></div>"
    );
  }
  function drawStudy(current) {
    const rotate = current === "angle";
    const viewer = one(
      rotate ? ".viewer:not(.daylight-test)" : ".daylight-test",
    );
    const isNight = rotate ? isDark() : night;
    const angle = rotate ? yaw : 0;
    viewer.classList.toggle("night-view", isNight);
    viewer.style.setProperty("--yaw", angle + "deg");
    viewer.style.setProperty("--slope", angle * 0.14 + "deg");
    if (!rotate) {
      press(".sun-switch button", night ? 1 : 0);
      one(".daylight").setAttribute("aria-hidden", night);
      one(".twilight").setAttribute("aria-hidden", !night);
    }
  }

  function bind(current) {
    if (current === "survey") drawPlacement(false);
    if (current === "placement") {
      const update = () => drawPlacement(true);
      update();
      all(".params input").forEach(
        (input, i) =>
          (input.oninput = () => {
            if (i) offset = input.value;
            else scale = input.value;
            input.nextElementSibling.textContent = input.value + (i ? "" : "%");
            update();
          }),
      );
    }
    if (current === "render")
      one(".stage input").oninput = (e) =>
        one(".stage:not(.facade)").style.setProperty(
          "--pos",
          e.target.value + "%",
        );
    if (current === "lighting" || current === "angle") {
      drawStudy(current);
      if (current === "lighting")
        all(".sun-switch button").forEach(
          (b, i) =>
            (b.onclick = (e) => {
              night = !!i;
              drawStudy(current);
            }),
        );
      else
        one(".angle-ui input").oninput = (e) => {
          yaw = Number(e.target.value);
          e.target.nextElementSibling.textContent = yaw + "°";
          drawStudy(current);
        };
    }
  }
  const titles = [
    "Find a nearby sign opportunity.",
    "Survey the storefront.",
    "Position the lettering.",
    "Compare the finished look.",
    "Switch on the backlight.",
    "Inspect the letter depth.",
    "Check the construction.",
    "Prepare the proposal.",
  ];
  tour.innerHTML = steps
    .map(
      (step, i) =>
        '<article class="study-item" aria-labelledby="title-' +
        step.id +
        '"><h3 id="title-' +
        step.id +
        '">' +
        titles[i] +
        '</h3><div class="study-media">' +
        step.render() +
        '</div><p class="tour-caption">' +
        step.caption +
        "</p></article>",
    )
    .join("");
  one(".switch").innerHTML = steps
    .map(
      (step, i) =>
        '<button type="button" data-view="' +
        step.id +
        '" aria-label="' +
        number(i + 1) +
        " " +
        step.name +
        '">' +
        number(i + 1) +
        "</button>",
    )
    .join("");
  // All three previews describe one sample. Reuse the proposal's actual breakdown.
  const budget = document.querySelector("#proof-pages .estimate-list");
  document.querySelector("[data-costs]").append(budget.cloneNode(true));
  for (const preview of document.querySelectorAll(".proposal-preview")) {
    preview.append(one("#proposal-preview").content.cloneNode(true));
    preview.querySelector("[data-estimate-total]").textContent =
      budget.lastElementChild.querySelector("dd").textContent;
    const status = preview.querySelector(".proposal-amount small");
    if (preview.classList.contains("demo-slide")) {
      preview
        .querySelector(".proposal-spec")
        .replaceChildren(budget.cloneNode(true));
      status.dataset.accuracy = "VISUAL_ONLY";
      status.textContent = "Visual only · Draft";
    } else if (preview.closest('[data-stage-visual="signatures"]')) {
      status.innerHTML =
        "<span>✓ Seller signed</span><span>✓ Client signed</span>";
    } else {
      status.textContent = "Valid for 30 days";
    }
  }
  syncArtwork();
  new MutationObserver(syncArtwork).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  steps.forEach((step) => bind(step.id));

  // Mount a real map only while its panel is being viewed for the first time.
  const visibleMaps = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.src = target.dataset.source;
      visibleMaps.unobserve(target);
    }
  });
  document
    .querySelectorAll(".discovery-preview")
    .forEach((frame) => visibleMaps.observe(frame));

  // Measure the snap points in layout coordinates. The final snap lines up
  // the right edge, including the partial next view on a phone.
  const cards = Array.from(tour.children);
  function snapPoint(i) {
    return Math.min(
      cards[i].offsetLeft - cards[0].offsetLeft,
      tour.scrollWidth - tour.clientWidth,
    );
  }
  function updateRail() {
    const x = tour.scrollLeft;
    let active = 0;
    cards.forEach((card, i) => {
      if (Math.abs(x - snapPoint(i)) < Math.abs(x - snapPoint(active)))
        active = i;
    });
    selected = active;
    press(".switch button", selected);
    one(".progress").textContent =
      number(selected + 1) + " / " + number(steps.length);
    one("#prev").disabled = x < 1;
    one("#next").disabled = x >= tour.scrollWidth - tour.clientWidth - 1;
  }
  function go(i) {
    const index = Math.max(0, Math.min(i, cards.length - 1));
    tour.scrollTo({
      left: snapPoint(index),
      behavior: motion() ? "smooth" : "instant",
    });
  }
  all(".switch button").forEach((b, i) => (b.onclick = () => go(i)));
  one("#prev").onclick = () => go(selected - 1);
  one("#next").onclick = () => go(selected + 1);
  tour.addEventListener("scroll", updateRail, { passive: true });
  new ResizeObserver(updateRail).observe(tour);
  tour.onkeydown = (e) => {
    if (e.target !== tour || !["ArrowLeft", "ArrowRight"].includes(e.key))
      return;
    e.preventDefault();
    go(selected + (e.key === "ArrowRight" ? 1 : -1));
  };
  updateRail();

  // Dragging, autoplay and arrow keys share the same timeline.
  function mountMarquee() {
    const reel = document.querySelector(".marquee");
    const track = reel.querySelector(".marquee-track");
    const names = track.firstElementChild;
    const copy = names.cloneNode(true);
    copy.setAttribute("aria-hidden", "true");
    track.append(copy);
    const toggle = document.querySelector("[data-motion-toggle]");
    const duration = 35500;
    // The return sees the next segment of the very same text, never a new
    // phrase. CSS subtracts the front plane's width before either projection.
    const side = document.createElement("div");
    side.className = "band-return";
    side.setAttribute("aria-hidden", "true");
    const corner = document.createElement("div");
    corner.className = "marquee";
    const continuation = track.cloneNode(true);
    corner.append(continuation);
    side.append(corner);
    reel.parentElement.after(side);
    const strips = [track, continuation].map((node) =>
      node.animate(
        [{ transform: "translateX(0)" }, { transform: "translateX(-50%)" }],
        { duration, iterations: Infinity, easing: "linear" },
      ),
    );
    let drag = null,
      hover = false;
    function sync() {
      const playing =
        motion() &&
        !document.hidden &&
        !drag &&
        !hover &&
        !reel.matches(":focus-visible");
      for (const strip of strips) {
        if (playing) strip.play();
        else strip.pause();
        if (reduced.matches) strip.currentTime = 0;
      }
    }
    function seek(time) {
      for (const strip of strips)
        strip.currentTime = ((time % duration) + duration) % duration;
    }
    reel.onscroll = () => {
      if (reduced.matches) corner.scrollLeft = reel.scrollLeft;
    };
    toggle.onclick = () => {
      const paused = document.body.toggleAttribute("data-paused");
      toggle.setAttribute(
        "aria-label",
        paused ? "Play clouds and marquee" : "Pause clouds and marquee",
      );
      sync();
    };
    for (const surface of [reel, corner]) {
      surface.onpointerenter = (e) => {
        hover = e.pointerType === "mouse";
        sync();
      };
      surface.onpointerleave = () => {
        hover = false;
        sync();
      };
      surface.onpointerdown = (e) => {
        if (reduced.matches || !e.isPrimary || e.button !== 0) return;
        drag = { x: e.clientX, time: strips[0].currentTime };
        surface.setPointerCapture(e.pointerId);
        sync();
      };
      surface.onpointermove = (e) => {
        if (drag && surface.hasPointerCapture(e.pointerId))
          seek(
            drag.time + ((drag.x - e.clientX) * duration) / names.offsetWidth,
          );
      };
      surface.onlostpointercapture = () => {
        drag = null;
        sync();
      };
    }
    reel.onfocus = sync;
    reel.onblur = sync;
    reel.onkeydown = (e) => {
      if (reduced.matches || !["ArrowLeft", "ArrowRight"].includes(e.key))
        return;
      e.preventDefault();
      seek(
        strips[0].currentTime +
          ((e.key === "ArrowLeft" ? -1 : 1) * duration) / 6,
      );
    };
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", () => {
      corner.scrollLeft = reel.scrollLeft = 0;
      sync();
    });
    // Start partway through the gap before Lettercraft.
    seek(duration * 0.91);
    sync();
  }
  mountMarquee();
})();
