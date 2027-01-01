"use client";

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import styles from "./resize-loupe.module.css";

const zoom = 3;
const ns = "http://www.w3.org/2000/svg";

// Sample the actual edge after layout, including canvas zoom and clamping.
// Use only already displayed art, without cloning form fields, controls or IDs.
export function ResizeLoupe({ handle }: { handle: Element }) {
  const lens = useRef<HTMLDivElement>(null);
  const scene = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const outer = lens.current;
    const inner = scene.current;
    const source = handle.closest("[data-resize-scene]");
    if (!source || !outer || !inner) return;
    function draw() {
      if (!outer || !inner || !source) return;
      const edge = handle.getBoundingClientRect();
      const x = edge.left + edge.width / 2;
      const y = edge.top + edge.height / 2;
      const size = outer.offsetWidth;
      const gap = 26;
      const left =
        x + gap + size + 8 <= window.innerWidth ? x + gap : x - size - gap;
      const top =
        left < 8 ? (y > size + gap ? y - size - gap : y + gap) : y - size / 2;
      outer.style.left =
        Math.max(8, Math.min(window.innerWidth - size - 8, left)) + "px";
      outer.style.top =
        Math.max(8, Math.min(window.innerHeight - size - 8, top)) + "px";
      inner.style.background = getComputedStyle(source).backgroundColor;
      const layers: Element[] = [];
      for (const original of source.querySelectorAll(
        "img[data-loupe-photo], [data-artwork-id] > img, svg[data-cabinet-view=front]",
      )) {
        const rect = original.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const radius = size / (2 * zoom);
        if (
          rect.right < x - radius ||
          rect.left > x + radius ||
          rect.bottom < y - radius ||
          rect.top > y + radius
        )
          continue;
        if (original instanceof HTMLImageElement) {
          if (!original.complete || !original.naturalWidth) continue;
          // Draw the visible crop only, including object-fit: contain.
          const canvas = document.createElement("canvas");
          const dpr = window.devicePixelRatio || 1;
          canvas.width = canvas.height = Math.ceil(size * dpr);
          const ctx = canvas.getContext("2d");
          if (!ctx) continue;
          const scale = Math.min(
            rect.width / original.naturalWidth,
            rect.height / original.naturalHeight,
          );
          // The DOM rectangle already includes the flat sign's independent
          // height. Only the underlying photo may be letterboxed.
          const photo = original.hasAttribute("data-loupe-photo");
          const w = photo ? original.naturalWidth * scale : rect.width;
          const h = photo ? original.naturalHeight * scale : rect.height;
          ctx.scale(dpr * zoom, dpr * zoom);
          ctx.drawImage(
            original,
            radius + rect.left - x + (rect.width - w) / 2,
            radius + rect.top - y + (rect.height - h) / 2,
            w,
            h,
          );
          layers.push(canvas);
        } else {
          const art = original.querySelector("[data-loupe-content]");
          if (!art) continue;
          const svg = document.createElementNS(ns, "svg");
          svg.setAttribute("viewBox", original.getAttribute("viewBox")!);
          const use = document.createElementNS(ns, "use");
          use.setAttribute("href", "#" + art.id);
          svg.append(use);
          Object.assign(svg.style, {
            left: (rect.left - x + radius) * zoom + "px",
            top: (rect.top - y + radius) * zoom + "px",
            width: rect.width * zoom + "px",
            height: rect.height * zoom + "px",
            overflow: "visible",
          });
          layers.push(svg);
        }
      }
      inner.replaceChildren(...layers);
    }
    draw();
    window.addEventListener("resize", draw);
    window.addEventListener("scroll", draw, true);
    return () => {
      window.removeEventListener("resize", draw);
      window.removeEventListener("scroll", draw, true);
    };
  });
  return createPortal(
    <div
      ref={lens}
      className={styles.loupe}
      data-resize-loupe=""
      aria-hidden="true"
    >
      <div ref={scene} className={styles.scene} />
      <svg className={styles.reticle} viewBox="0 0 140 140" fill="none">
        <path
          d="M70 0V64M70 76V140M0 70H64M76 70H140"
          stroke="white"
          strokeWidth="3"
          opacity=".85"
        />
        <path
          d="M70 0V64M70 76V140M0 70H64M76 70H140"
          stroke="#0369a1"
          strokeWidth="1.3"
        />
      </svg>
      <span>3×</span>
    </div>,
    document.body,
  );
}
