"use client";
import { useEffect, useRef, useState } from "react";
import { signArea } from "./area";
import s from "../editorial.module.css";

function completed() {
  document.dispatchEvent(new CustomEvent("signflow:tool-complete"));
}
const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 4 });
function display(n: number) {
  return n < 0.0001 ? "<0.0001" : format.format(n);
}

export function AreaCalculator() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [answer, setAnswer] = useState<ReturnType<typeof signArea>>(null);
  const [invalid, setInvalid] = useState(false);
  function clear() {
    setAnswer(null);
    setInvalid(false);
  }
  return (
    <div className={s.calculator}>
      <form
        onReset={clear}
        onChange={clear}
        onSubmit={(event) => {
          event.preventDefault();
          // Inputs use IDs only so a native submit before hydration cannot put
          // dimensions in a URL, a server log or navigation history.
          const fields = event.currentTarget.elements;
          const field = (key: string) =>
            (fields.namedItem(key) as HTMLInputElement).value;
          const result = signArea([
            field("WidthFeet"),
            field("WidthInches"),
            field("HeightFeet"),
            field("HeightInches"),
          ]);
          setAnswer(result);
          setInvalid(!result);
          if (result) completed();
        }}
      >
        {["Width", "Height"].map((axis) => (
          <fieldset key={axis}>
            <legend>{axis}</legend>
            {["Feet", "Inches"].map((unit) => (
              <label key={unit}>
                <input
                  aria-label={axis + " in " + unit.toLowerCase()}
                  id={axis + unit}
                  inputMode={unit === "Feet" ? "numeric" : "decimal"}
                  autoComplete="off"
                  placeholder="0"
                />
                <span>{unit === "Feet" ? "ft" : "in"}</span>
              </label>
            ))}
          </fieldset>
        ))}
        {invalid && (
          <p role="alert">
            Enter a positive width and height. Use whole feet and inches below
            12, with up to four decimal places.
          </p>
        )}
        <noscript>
          Enable JavaScript for automatic conversion, or use the formula below.
        </noscript>
        <div className={s.actions}>
          <button type="submit" disabled={!ready} className={s.button}>
            Calculate area <span aria-hidden>→</span>
          </button>
          <button type="reset" className={s.textLink}>
            Clear
          </button>
        </div>
      </form>
      <div className={s.answer} role="status" aria-live="polite">
        <span>Rectangular face area</span>
        <strong>
          {answer ? display(answer.sqFt) : "—"} <i>ft²</i>
        </strong>
        {answer ? (
          <span>
            {display(answer.sqIn)} in² &nbsp; / &nbsp; {display(answer.sqM)} m²
          </span>
        ) : (
          <span>Width × height</span>
        )}
      </div>
    </div>
  );
}

const survey = [
  {
    title: "Identify the storefront",
    tasks: [
      "Confirm the street address, suite and tenant name.",
      "Mark each proposed sign location on a wide photo.",
      "Record the visit date and who can confirm access.",
    ],
  },
  {
    title: "Photograph the site",
    tasks: [
      "Take a straight-on photo with the entire sign band visible.",
      "Capture the approach from both directions.",
      "Get close-ups of seams, obstructions and existing fixings.",
    ],
  },
  {
    title: "Check dimensions",
    tasks: [
      "Record the usable width and height with units.",
      "Measure a reference on the mounting plane and mark both endpoints on the photo.",
      "Note clearances to windows, canopy and adjacent signs.",
    ],
  },
  {
    title: "Document open items",
    tasks: [
      "Note the visible wall finish and any unknown backing.",
      "Record access restrictions and who can confirm power availability.",
      "List outstanding landlord or permit questions and assign a follow-up.",
    ],
  },
];
const count = survey.reduce((sum, block) => sum + block.tasks.length, 0);
export function SurveyChecklist() {
  const form = useRef<HTMLFormElement>(null);
  const [done, setDone] = useState<number | null>(null);
  // Native checkboxes remain usable before hydration, including on slow networks.
  // Read their existing state on mount without replaying an analytics event.
  useEffect(() => {
    setDone(form.current?.querySelectorAll("input:checked").length ?? 0);
  }, []);
  return (
    <form
      ref={form}
      data-survey-checklist=""
      className={s.checklist}
      onReset={() => setDone(0)}
      onChange={(event) => {
        setDone(event.currentTarget.querySelectorAll("input:checked").length);
      }}
    >
      <div className={s.controls}>
        <div>
          <span role="status">
            {done ?? 0} of {count} checked
          </span>
          <progress
            max={count}
            value={done ?? 0}
            aria-label="Survey progress"
          />
        </div>
        <div className={s.actions}>
          <button type="reset" className={s.textLink}>
            Reset
          </button>
          <button
            type="button"
            disabled={done === null}
            className={s.button}
            onClick={() => window.print()}
          >
            Print checklist
          </button>
        </div>
      </div>
      <div className={s.paper}>
        Site / suite _____________________ &nbsp; Date __________ &nbsp;
        Surveyor ______________
      </div>
      <div className={s.tasks}>
        {survey.map((block) => (
          <fieldset key={block.title}>
            <legend>{block.title}</legend>
            {block.tasks.map((task) => (
              <label key={task}>
                <input type="checkbox" />
                <span>{task}</span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <p>
        Checks stay on this page only. Print a copy before you leave or refresh.
      </p>
      <div className={s.paper}>
        Notes
        _____________________________________________________________________
        <p>SignFlow · signflow.cn/tools/site-survey-checklist</p>
      </div>
    </form>
  );
}
