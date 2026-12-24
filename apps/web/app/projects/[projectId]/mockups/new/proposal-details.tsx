"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  formatProposalDate,
  formatProposalDimension,
  formatProposalMoney,
  validProposalDimension,
} from "./proposal-details-model";
import {
  canExportProposalDxf,
  downloadProposalDxf,
  proposalCadInput,
} from "./proposal-cad-export";
import {
  ProposalFrontView,
  ProposalSectionView,
} from "./proposal-details-diagrams";
import styles from "./proposal-details.module.css";
import {
  emptyFabricationDraft,
  readFabricationDraft,
  saveFabricationDraft,
  validateFabricationDraft,
  type FabricationDraft,
} from "./proposal-fabrication-draft";
import { ProposalPricingInputError } from "./proposal-price-client";
import type { LoadedBudget } from "./proposal-budget-persistence";
import type { ChannelLetterBudgetResult } from "./proposal-price-calculation";

export type ProposalEstimate = Readonly<{
  totalCents: number;
  materialsCents: number;
  laborCents: number;
  installationCents: number;
  addOnsCents: number;
  subtotalCents: number;
  rangeLowCents?: number;
  rangeHighCents?: number;
}>;
export type ProposalDetailsProps = Readonly<{
  signName: string;
  signType: string;
  widthInches: number | null;
  heightInches: number | null;
  depthInches?: number | null;
  accuracy: string;
  hasReferenceScale?: boolean;
  artworkUrl?: string | null;
  artworkFallbackUrl?: string | null;
  artworkAspectRatio?: number | null;
  textLabel?: string | null;
  faceMaterial?: string | null;
  returnMaterial?: string | null;
  returnDescription?: string | null;
  fabricationDraftKey?: string;
  backingMaterial?: string | null;
  frameMaterial?: string | null;
  illumination?: string | null;
  mounting?: string | null;
  colors?: Readonly<{
    face?: string | null;
    return?: string | null;
    led?: string | null;
  }>;
  elements?: readonly Readonly<{
    id: string;
    label: string;
    draftArtwork?: boolean;
    widthInches: number | null;
    heightInches: number | null;
    letterCount?: number | null;
    signType?: string;
    accuracy?: string;
    hasReferenceScale?: boolean;
    dimensionsFrozen?: boolean;
    depthInches?: number | null;
    faceMaterial?: string | null;
    returnMaterial?: string | null;
    returnDescription?: string | null;
    backingMaterial?: string | null;
    frameMaterial?: string | null;
    illumination?: string | null;
    mounting?: string | null;
    colors?: ProposalDetailsProps["colors"];
    fabricationDraftKey?: string;
    artworkCrop?: Readonly<{
      left: number;
      top: number;
      width: number;
      height: number;
    }>;
    artworkUrl?: string | null;
    artworkFallbackUrl?: string | null;
    artworkAspectRatio?: number | null;
    textLabel?: string | null;
  }>[];
  createdAt?: string | null;
  generatedAt?: string | null;
  savedAt?: string | null;
  generationSeconds?: number | null;
  iteration?: number | null;
  localCodes?: ReactNode;
  estimate?: ProposalEstimate | null;
  onCalculate?: () => Promise<ChannelLetterBudgetResult>;
  onLoadBudget?: (signal: AbortSignal) => Promise<LoadedBudget | null>;
  budgetRevision?: number;
}>;

export function deriveReferencedDimensions(
  widthInches: number | null,
  heightInches: number | null,
  decodedInkRatio: number | null,
): Readonly<{ widthInches: number | null; heightInches: number | null }> {
  if (
    !decodedInkRatio ||
    !Number.isFinite(decodedInkRatio) ||
    decodedInkRatio <= 0
  )
    return { widthInches, heightInches };
  if (
    validProposalDimension(widthInches) &&
    !validProposalDimension(heightInches)
  )
    return { widthInches, heightInches: widthInches / decodedInkRatio };
  if (
    validProposalDimension(heightInches) &&
    !validProposalDimension(widthInches)
  )
    return { widthInches: heightInches * decodedInkRatio, heightInches };
  return { widthInches, heightInches };
}

type ProposalElement = NonNullable<ProposalDetailsProps["elements"]>[number];

function elementArtworkUrl(
  element: ProposalElement,
  inheritedUrl: string | null | undefined,
) {
  return element.artworkUrl === undefined
    ? !element.artworkCrop && element.textLabel
      ? null
      : inheritedUrl
    : element.artworkUrl;
}

export function referencedElementDimensions(
  element: ProposalElement,
  inheritedUrl: string | null | undefined,
  decoded: { source: string; ratio: number } | undefined,
  hasReferenceScale: boolean,
) {
  if (element.dimensionsFrozen)
    return {
      widthInches: element.widthInches,
      heightInches: element.heightInches,
    };
  const source = elementArtworkUrl(element, inheritedUrl);
  return deriveReferencedDimensions(
    element.widthInches,
    element.heightInches,
    hasReferenceScale && source && decoded?.source === source
      ? decoded.ratio
      : null,
  );
}

export function ProposalDetails(props: ProposalDetailsProps) {
  return (
    <ProposalDetailsContent
      key={
        props.fabricationDraftKey ??
        `${props.signName}:${props.artworkUrl ?? ""}`
      }
      {...props}
    />
  );
}

function ProposalDetailsContent(
  input: ProposalDetailsProps & {
    specificationOnly?: boolean;
    onElementAspectRatio?: (id: string, source: string, ratio: number) => void;
  },
) {
  const primary = input.elements?.[0];
  const cardInput = { ...input, ...primary };
  const fabricationDraftKey =
    primary?.fabricationDraftKey ??
    (input.fabricationDraftKey
      ? `${input.fabricationDraftKey}:${primary?.id ?? "main"}`
      : undefined);
  const [exportingCad, setExportingCad] = useState(false);
  const [cadExportError, setCadExportError] = useState<string | null>(null);
  const [decodedRatios, setDecodedRatios] = useState<
    Record<string, { source: string; ratio: number }>
  >({});
  const [draft, setDraft] = useState<FabricationDraft>({
    depthInches: cardInput.depthInches?.toString() ?? "",
    returnMaterial: cardInput.returnMaterial ?? "",
  });
  const [storageState, setStorageState] = useState<
    "LOADING" | "UNSAVED" | "SAVED" | "UNAVAILABLE"
  >(fabricationDraftKey ? "LOADING" : "UNSAVED");
  useEffect(() => {
    if (!fabricationDraftKey) return;
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      /* Keep editing available and report the unsaved state. */
    }
    const result = readFabricationDraft(storage, fabricationDraftKey);
    if (result.saved) setDraft(result.draft);
    setStorageState(
      !result.available ? "UNAVAILABLE" : result.saved ? "SAVED" : "UNSAVED",
    );
  }, [fabricationDraftKey]);
  const errors = validateFabricationDraft(draft);
  const allElements = input.elements?.map((element) => {
    const decoded = decodedRatios[element.id];
    return {
      ...element,
      ...referencedElementDimensions(
        element,
        input.artworkUrl,
        decoded,
        (element.hasReferenceScale ?? input.hasReferenceScale) === true,
      ),
    };
  });
  // A logo keeps its card when it moves from the canvas into a saved version.
  const separateCard = (_element: ProposalElement, index: number) => index > 0;
  const elements = allElements?.filter(
    (element, index) => !separateCard(element, index),
  );
  const additions = allElements?.filter(separateCard);
  const props: ProposalDetailsProps = {
    ...cardInput,
    elements,
    widthInches:
      (primary?.dimensionsFrozen ||
        cardInput.hasReferenceScale === true ||
        (input.elements?.length ?? 0) > 1) &&
      elements?.length === 1
        ? elements[0]!.widthInches
        : input.widthInches,
    heightInches:
      (primary?.dimensionsFrozen ||
        cardInput.hasReferenceScale === true ||
        (input.elements?.length ?? 0) > 1) &&
      elements?.length === 1
        ? elements[0]!.heightInches
        : input.heightInches,
    depthInches: errors.depthInches
      ? null
      : draft.depthInches.trim()
        ? Number(draft.depthInches)
        : null,
    returnMaterial: errors.returnMaterial
      ? null
      : draft.returnMaterial.trim() || null,
  };
  function changeDraft(field: keyof FabricationDraft, value: string) {
    const next = { ...draft, [field]: value };
    setDraft(next);
    if (
      !fabricationDraftKey ||
      Object.keys(validateFabricationDraft(next)).length
    ) {
      setStorageState("UNSAVED");
      return;
    }
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
    } catch {
      /* saveFabricationDraft reports unavailable storage. */
    }
    setStorageState(
      saveFabricationDraft(storage, fabricationDraftKey, next)
        ? "SAVED"
        : "UNAVAILABLE",
    );
  }
  const cadInput = proposalCadInput({ ...props, elements: allElements });
  const canExportDxf = canExportProposalDxf(cadInput);
  function sizeSummary(
    width: number | null,
    height: number | null,
    preview: boolean,
    hasArtwork: boolean,
  ) {
    const known =
      validProposalDimension(width) && validProposalDimension(height);
    const calibrated = props.accuracy === "FIELD_CALIBRATED";
    const measured = calibrated && known && !preview;
    let note = "Reference measurement required";
    if (known) {
      const area = Math.round((width * height * 100) / 144) / 100;
      const reference = calibrated
        ? "Reference measurement supplied"
        : props.hasReferenceScale
          ? "Calibration review required"
          : "Configured dimensions; reference measurement required";
      note = `${area} sq ft · ${reference}`;
    } else if (props.hasReferenceScale) {
      note = hasArtwork ? "Artwork dimensions unavailable" : "Artwork required";
    }
    return (
      <>
        <p className={styles.dimensions}>
          {known
            ? `${formatProposalDimension(width)} W × ${formatProposalDimension(height)} H`
            : "Dimensions not available"}
        </p>
        <span className={measured ? styles.measured : styles.visualOnly}>
          {preview && known
            ? "2D estimate"
            : measured
              ? "FIELD_CALIBRATED"
              : "VISUAL_ONLY"}
        </span>
        <p className={styles.area}>{note}</p>
      </>
    );
  }
  const materials = [
    ["Face", props.faceMaterial],
    ["Return material", props.returnMaterial],
    ...(props.returnDescription
      ? [["Return configuration", props.returnDescription]]
      : []),
    ["Backing", props.backingMaterial],
    ["Frame", props.frameMaterial],
    ["Lighting", props.illumination],
    ["Mounting", props.mounting],
  ];
  const multiple = (props.elements?.length ?? 0) > 1;
  const frontProps = (element: ProposalElement) => ({
    ...props,
    ...element,
    signName: element.label,
    signType:
      element.signType ||
      (element.draftArtwork ? "Sign type not specified" : props.signType),
    widthInches: element.widthInches,
    heightInches: element.heightInches,
    artworkUrl: elementArtworkUrl(element, props.artworkUrl),
    artworkFallbackUrl:
      element.artworkFallbackUrl === undefined
        ? props.artworkFallbackUrl
        : element.artworkFallbackUrl,
    artworkAspectRatio: element.artworkAspectRatio ?? props.artworkAspectRatio,
    textLabel: element.textLabel ?? null,
    artworkCrop: element.artworkCrop,
    onArtworkAspectRatio:
      element.draftArtwork ||
      !input.hasReferenceScale ||
      validProposalDimension(element.widthInches) ===
        validProposalDimension(element.heightInches)
        ? undefined
        : (ratio: number) => {
            const source = elementArtworkUrl(element, props.artworkUrl);
            if (!source) return;
            setDecodedRatios((current) => {
              const previous = current[element.id];
              if (previous?.source === source && previous.ratio === ratio)
                return current;
              return {
                ...current,
                [element.id]: { source, ratio },
              };
            });
            input.onElementAspectRatio?.(element.id, source, ratio);
          },
  });
  const measuredGroup =
    props.accuracy === "FIELD_CALIBRATED" &&
    validProposalDimension(props.widthInches) &&
    validProposalDimension(props.heightInches);
  const elementDetails = (
    <div className={styles.elementCard}>
      <h3 className={styles.eyebrow}>Per-element dimensions</h3>
      <div className={styles.tableWrap}>
        <table>
          <thead>
            <tr>
              <th>Element</th>
              <th>Width</th>
              <th>Height</th>
            </tr>
          </thead>
          <tbody>
            {allElements?.length ? (
              allElements.map((element) => (
                <tr key={element.id}>
                  <td>{element.label}</td>
                  <td>{formatProposalDimension(element.widthInches)}</td>
                  <td>{formatProposalDimension(element.heightInches)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={3}>Element dimensions not available</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <h3 className={styles.eyebrow}>Colors</h3>
      <div className={styles.colors}>
        {(
          [
            ["Face Color", props.colors?.face],
            ["Return Color", props.colors?.return],
            ["LED Color", props.colors?.led],
          ] as const
        ).map(([label, value]) => (
          <Color key={label} label={label} value={value} />
        ))}
      </div>
      <h3 className={styles.eyebrow}>Options</h3>
      <dl className={styles.options}>
        {[
          ["Illumination Type", props.illumination],
          ["Face Material", props.faceMaterial],
          ["Mounting", props.mounting],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "Not specified"}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
  return (
    <div
      className={input.specificationOnly ? undefined : styles.details}
      data-proposal-details={input.specificationOnly ? undefined : "true"}
    >
      <section
        className={styles.card}
        aria-label={
          input.specificationOnly
            ? `Sign Specifications · ${input.signName}`
            : "Sign Specifications"
        }
      >
        <h2 className={styles.cardTitle}>
          <SmallIcon kind="ruler" />
          Sign Specifications
          {input.specificationOnly ? ` · ${input.signName}` : ""}
        </h2>
        <div className={styles.overview}>
          <div>
            {multiple ? (
              <div
                className={styles.elementMeasurements}
                aria-label={`${props.elements!.length} sign elements`}
              >
                {props.elements!.map((element) => (
                  <div key={element.id}>
                    <strong>{element.label}</strong>
                    <span className={styles.typeTag}>
                      {element.signType ||
                        props.signType ||
                        "Sign type not specified"}
                    </span>
                    <p className={styles.dimensions}>
                      {formatProposalDimension(element.widthInches)} W ×{" "}
                      {formatProposalDimension(element.heightInches)} H
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <span className={styles.typeTag}>
                  {props.signType || "Sign type not specified"}
                </span>
                {sizeSummary(
                  props.widthInches,
                  props.heightInches,
                  Boolean(elements?.[0]?.draftArtwork),
                  Boolean(elements?.[0]?.artworkUrl || props.artworkUrl),
                )}
              </>
            )}
            {multiple && (
              <>
                <span
                  className={
                    measuredGroup ? styles.measured : styles.visualOnly
                  }
                >
                  {measuredGroup ? "FIELD_CALIBRATED" : "VISUAL_ONLY"}
                </span>
                <p className={styles.area}>
                  Each sign element is measured separately below.
                </p>
              </>
            )}
          </div>
          {!input.specificationOnly && (
            <button
              className={styles.button}
              disabled={!canExportDxf || exportingCad}
              type="button"
              title={
                canExportDxf
                  ? "Download a DXF outline of this sign"
                  : "Add dimensions before exporting CAD"
              }
              onClick={() => {
                setExportingCad(true);
                setCadExportError(null);
                // Yield one frame so the busy label paints before the sync work.
                window.setTimeout(() => {
                  void downloadProposalDxf(cadInput)
                    .catch(() =>
                      setCadExportError("Could not export CAD. Try again."),
                    )
                    .finally(() => setExportingCad(false));
                }, 0);
              }}
            >
              <SmallIcon kind="download" />
              {exportingCad ? "Exporting…" : "Export CAD"}
            </button>
          )}
          {cadExportError ? (
            <p className={styles.cadExportError} role="alert">
              {cadExportError}
            </p>
          ) : null}
        </div>
        <div className={styles.diagramGrid}>
          <div>
            <h3 className={styles.eyebrow}>Front view</h3>
            {multiple ? (
              props.elements!.map((element) => (
                <div key={element.id} className={styles.elementFront}>
                  <h4>{element.label}</h4>
                  <ProposalFrontView {...frontProps(element)} />
                </div>
              ))
            ) : (
              <ProposalFrontView
                {...(props.elements?.[0]
                  ? frontProps(props.elements[0])
                  : props)}
                signName={
                  additions?.length ? elements![0]!.label : props.signName
                }
              />
            )}
          </div>
          <div>
            <h3 className={styles.eyebrow}>Cross-section detail</h3>
            {multiple ? (
              <p className={styles.sectionContext}>
                Construction details for {props.elements![0]!.label}
              </p>
            ) : null}
            {fabricationDraftKey ? (
              <fieldset className={styles.fabricationFields}>
                <legend>Fabrication draft</legend>
                <p className={styles.fabricationStatus} role="status">
                  {storageState === "SAVED"
                    ? "Saved in this browser"
                    : storageState === "LOADING"
                      ? "Loading browser draft…"
                      : storageState === "UNAVAILABLE"
                        ? "Not saved in this browser"
                        : "Not saved yet"}
                </p>
                <div>
                  <label>
                    Depth (in)
                    <input
                      type="text"
                      inputMode="decimal"
                      value={draft.depthInches}
                      onChange={(event) =>
                        changeDraft("depthInches", event.target.value)
                      }
                      aria-invalid={Boolean(errors.depthInches)}
                      aria-label="Depth (in)"
                    />
                    {errors.depthInches ? (
                      <small role="alert">{errors.depthInches}</small>
                    ) : null}
                  </label>
                  <label>
                    Return material
                    <input
                      type="text"
                      value={draft.returnMaterial}
                      maxLength={80}
                      onChange={(event) =>
                        changeDraft("returnMaterial", event.target.value)
                      }
                      aria-invalid={Boolean(errors.returnMaterial)}
                      aria-label="Return material"
                    />
                    {errors.returnMaterial ? (
                      <small role="alert">{errors.returnMaterial}</small>
                    ) : null}
                  </label>
                </div>
              </fieldset>
            ) : null}
            <ProposalSectionView
              {...props}
              signType={
                multiple
                  ? (props.elements![0]!.signType ?? props.signType)
                  : props.signType
              }
              widthInches={
                multiple ? props.elements![0]!.widthInches : props.widthInches
              }
              heightInches={
                multiple ? props.elements![0]!.heightInches : props.heightInches
              }
              signName={multiple ? props.elements![0]!.label : props.signName}
            />
            <div className={styles.materialSummary}>
              {materials.map(([label, value]) => (
                <div key={label}>
                  <span>{label}:</span> {value || "Not specified"}
                </div>
              ))}
            </div>
          </div>
        </div>
        {!input.specificationOnly && !additions?.length && elementDetails}
      </section>
      {additions?.map((element) => (
        <ProposalDetailsContent
          key={element.id}
          {...input}
          {...frontProps(element)}
          elements={[element]}
          fabricationDraftKey={input.fabricationDraftKey}
          onElementAspectRatio={(id, source, ratio) => {
            setDecodedRatios((current) => {
              const previous = current[id];
              return previous?.source === source && previous.ratio === ratio
                ? current
                : { ...current, [id]: { source, ratio } };
            });
          }}
          specificationOnly
        />
      ))}
      {additions?.length ? (
        <div className={styles.card}>{elementDetails}</div>
      ) : null}
      {!input.specificationOnly && (
        <>
          <PriceEstimate
            key={JSON.stringify([
              Boolean(input.onLoadBudget),
              input.signType,
              input.widthInches,
              input.accuracy,
              input.illumination,
              input.mounting,
              input.elements?.map((item) => [
                item.id, item.signType, item.widthInches, item.heightInches,
                item.letterCount, item.accuracy, item.illumination, item.mounting,
              ]),
            ])}
            estimate={props.estimate}
            onCalculate={props.onCalculate}
            onLoadBudget={props.onLoadBudget}
            budgetRevision={props.budgetRevision}
          />
          {props.localCodes}
          <section className={styles.metadata} aria-label="Details">
            <h2>Details</h2>
            <dl>
              <div>
                <dt>Photo created</dt>
                <dd>{formatProposalDate(props.createdAt)}</dd>
              </div>
              <div>
                <dt>Mockup saved</dt>
                <dd>
                  {formatProposalDate(props.savedAt ?? props.generatedAt)}
                </dd>
              </div>
              <div>
                <dt>Generation Time</dt>
                <dd>
                  {typeof props.generationSeconds === "number" &&
                  Number.isFinite(props.generationSeconds) &&
                  props.generationSeconds > 0
                    ? `${props.generationSeconds}s`
                    : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt>Iteration</dt>
                <dd>
                  {Number.isSafeInteger(props.iteration) && props.iteration! > 0
                    ? `#${props.iteration}`
                    : "Not recorded"}
                </dd>
              </div>
            </dl>
          </section>
        </>
      )}
    </div>
  );
}

function Color({
  label,
  value,
}: Readonly<{ label: string; value: string | null | undefined }>) {
  const color = value && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
  return (
    <div className={styles.color}>
      {color ? (
        <span
          className={styles.swatch}
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
      ) : null}
      <span>
        {label}
        <small>{color || "Not specified"}</small>
      </span>
    </div>
  );
}

function validEstimate(
  estimate: ProposalEstimate | null | undefined,
): estimate is ProposalEstimate {
  if (!estimate) return false;
  const nonnegative = [
    estimate.totalCents,
    estimate.subtotalCents,
    estimate.materialsCents,
    estimate.laborCents,
    estimate.installationCents,
    estimate.addOnsCents,
  ].every((value) => Number.isSafeInteger(value) && value >= 0);
  return (
    nonnegative &&
    estimate.materialsCents +
      estimate.laborCents +
      estimate.installationCents +
      estimate.addOnsCents ===
      estimate.subtotalCents
  );
}

function PriceEstimate({
  estimate,
  onCalculate,
  onLoadBudget,
  budgetRevision,
}: Readonly<{
  estimate: ProposalEstimate | null | undefined;
  onCalculate?: () => Promise<ChannelLetterBudgetResult>;
  onLoadBudget?: (signal: AbortSignal) => Promise<LoadedBudget | null>;
  budgetRevision?: number;
}>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [range, setRange] = useState(false);
  const [editingPrice, setEditingPrice] = useState(false);
  const [priceDraft, setPriceDraft] = useState("");
  const [overrideCents, setOverrideCents] = useState<number | null>(null);
  const [calculated, setCalculated] =
    useState<ChannelLetterBudgetResult | null>(null);
  const [previewCents, setPreviewCents] = useState<number | null>(null);
  const [loadingSaved, setLoadingSaved] = useState(Boolean(onLoadBudget));
  const [calculating, setCalculating] = useState(false);
  const [calculationError, setCalculationError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const loadBudget = useRef(onLoadBudget);
  loadBudget.current = onLoadBudget;
  useEffect(() => {
    const load = loadBudget.current;
    if (!load) {
      setLoadingSaved(false);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    setLoadingSaved(true);
    setLoadFailed(false);
    // Let a discarded mount cancel before starting a duplicate budget GET.
    Promise.resolve()
      .then(() => (signal.aborted ? null : load(signal)))
      .then((loaded) => {
        if (signal.aborted) return;
        const result = loaded && validEstimate(loaded.result.estimate)
          ? loaded.result
          : null;
        setCalculated(loaded?.persisted ? result : null);
        setPreviewCents(!loaded?.persisted && result ? result.estimate.totalCents : null);
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        setCalculated(null);
        setPreviewCents(null);
        setLoadFailed(!(error instanceof ProposalPricingInputError));
      })
      .finally(() => {
        if (!signal.aborted) setLoadingSaved(false);
      });
    return () => controller.abort();
  }, [budgetRevision, retry]);
  const currentEstimate = calculated?.estimate ?? estimate;
  const available = validEstimate(currentEstimate);
  const hasRange =
    available &&
    Number.isSafeInteger(currentEstimate.rangeLowCents) &&
    Number.isSafeInteger(currentEstimate.rangeHighCents) &&
    currentEstimate.rangeLowCents! >= 0 &&
    currentEstimate.rangeHighCents! >= currentEstimate.rangeLowCents!;
  const lines = available
    ? ([
        ["Materials", currentEstimate.materialsCents],
        ["Labor", currentEstimate.laborCents],
        ["Installation", currentEstimate.installationCents],
        ["Add-ons", currentEstimate.addOnsCents],
        ["Subtotal", currentEstimate.subtotalCents],
      ] as const)
    : [];
  const displayCents =
    overrideCents ?? (available ? currentEstimate.totalCents : 0);
  const beginPriceEdit = () => {
    setPriceDraft((displayCents / 100).toFixed(2));
    setEditingPrice(true);
  };
  const commitPriceEdit = () => {
    const parsed = Number.parseFloat(priceDraft.replace(/[^0-9.]/g, ""));
    setOverrideCents(
      Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) : null,
    );
    setEditingPrice(false);
  };
  return (
    <section
      className={`${styles.card} ${styles.estimate}`}
      aria-label="Price estimate"
    >
      <div className={styles.estimateHeading}>
        <span className={styles.estimateIcon}>
          <SmallIcon kind="calculator" />
        </span>
        <div>
          <h2>Price estimate</h2>
          <p>
            {available
              ? calculated
                ? "Budgetary estimate from saved pricing"
                : "Estimate from the selected quote"
              : loadingSaved
                ? "Loading saved estimate…"
                : loadFailed
                  ? "Could not load the saved estimate."
                  : previewCents !== null
                    ? `Budgetary estimate ${formatProposalMoney(previewCents)} · Not saved`
                    : "Price estimate unavailable"}
          </p>
        </div>
      </div>
      {available ? (
        <>
          <div className={styles.estimateValue}>
            {editingPrice ? (
              <div className={styles.priceEditRow}>
                <label className={styles.priceInput}>
                  <span aria-hidden="true">$</span>
                  <input
                    autoFocus
                    inputMode="decimal"
                    aria-label="Price estimate amount"
                    value={priceDraft}
                    onChange={(event) => setPriceDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") commitPriceEdit();
                      if (event.key === "Escape") setEditingPrice(false);
                    }}
                  />
                </label>
                <div className={styles.priceEditActions}>
                  <button
                    type="button"
                    aria-label="Confirm price estimate"
                    onClick={commitPriceEdit}
                  >
                    <SmallIcon kind="check" />
                  </button>
                  <button
                    type="button"
                    aria-label="Cancel price estimate edit"
                    onClick={() => setEditingPrice(false)}
                  >
                    <SmallIcon kind="close" />
                  </button>
                </div>
              </div>
            ) : (
              <div className={styles.estimateTotalRow}>
                <strong className={styles.estimateTotal}>
                  {formatProposalMoney(displayCents)}
                </strong>
                <button
                  type="button"
                  aria-label="Edit price estimate"
                  onClick={beginPriceEdit}
                >
                  <SmallIcon kind="pencil" />
                </button>
              </div>
            )}
            <p className={styles.priceBreakdown}>
              Materials: {formatProposalMoney(currentEstimate.materialsCents)}
              <span> · </span>
              Labor: {formatProposalMoney(currentEstimate.laborCents)}
              <span> · </span>
              Install: {formatProposalMoney(currentEstimate.installationCents)}
            </p>
            {range && hasRange ? (
              <p className={styles.priceRange}>
                Range: {formatProposalMoney(currentEstimate.rangeLowCents!)} –{" "}
                {formatProposalMoney(currentEstimate.rangeHighCents!)}
              </p>
            ) : null}
          </div>
          <div className={styles.estimateActions}>
            <button
              type="button"
              aria-label="Recalculate price estimate"
              title="Restore the saved price breakdown"
              onClick={() => {
                setOverrideCents(null);
                setEditingPrice(false);
                setRange(false);
              }}
            >
              <SmallIcon kind="refresh" />
            </button>
            <button
              type="button"
              className={styles.rangeToggle}
              aria-pressed={range}
              disabled={!hasRange}
              onClick={() => setRange((value) => !value)}
            >
              <SmallIcon kind="eye" />
              <span>{range ? "Hide range" : "Show range"}</span>
            </button>
            <button
              className={styles.button}
              ref={trigger}
              type="button"
              onClick={() => dialog.current?.showModal()}
            >
              View details
            </button>
          </div>
          <dialog
            ref={dialog}
            className={styles.pricingDialog}
            aria-label="Pricing details"
            onClose={() => {
              if (
                document.activeElement === document.body ||
                dialog.current?.contains(document.activeElement)
              )
                trigger.current?.focus({ preventScroll: true });
            }}
          >
            <header>
              <div>
                <h2>Pricing details</h2>
                <p>
                  {calculated
                    ? `Budgetary estimate · pricing book v${calculated.trace.pricingBookVersion}`
                    : "Breakdown from the selected quote"}
                </p>
              </div>
              <button
                className={styles.close}
                type="button"
                aria-label="Close pricing details"
                onClick={() => dialog.current?.close()}
              >
                ×
              </button>
            </header>
            <div className={styles.pricingSheet}>
              <header>
                <h3>Pricing breakdown</h3>
                {hasRange ? (
                  <button
                    type="button"
                    className={styles.button}
                    aria-pressed={range}
                    onClick={() => setRange((value) => !value)}
                  >
                    {range ? "Hide range" : "Show range"}
                  </button>
                ) : null}
              </header>
              <dl>
                {lines.map(([label, cents]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{formatProposalMoney(cents)}</dd>
                  </div>
                ))}
                <div className={styles.pricingTotal}>
                  <dt>Estimated total</dt>
                  <dd>
                    {range && hasRange
                      ? `${formatProposalMoney(currentEstimate.rangeLowCents!)} – ${formatProposalMoney(currentEstimate.rangeHighCents!)}`
                      : formatProposalMoney(displayCents)}
                  </dd>
                </div>
              </dl>
              {calculated ? (
                <>
                  {calculated.trace.assumptions.length ? (
                    <p>{calculated.trace.assumptions.join(" ")}</p>
                  ) : null}
                  <p>Excludes {calculated.trace.exclusions.join(", ")}.</p>
                </>
              ) : null}
            </div>
          </dialog>
        </>
      ) : loadingSaved ? null : loadFailed ? (
        <button
          className={styles.button}
          type="button"
          onClick={() => setRetry((value) => value + 1)}
        >
          Retry loading estimate
        </button>
      ) : (
        <>
          <button
            className={styles.button}
            type="button"
            disabled={!onCalculate || calculating}
            title={
              !onCalculate
                ? "An organization price book is required"
                : undefined
            }
            onClick={async () => {
              if (!onCalculate || calculating || loadingSaved) return;
              setCalculationError("");
              setCalculating(true);
              try {
                const next = await onCalculate();
                if (
                  next.estimateClass !== "BUDGETARY" ||
                  !validEstimate(next.estimate) ||
                  !Number.isSafeInteger(next.trace.pricingBookVersion)
                )
                  throw new Error("Invalid calculation result");
                setCalculated(next);
              } catch (error) {
                setCalculationError(
                  error instanceof Error
                    ? error.message
                    : "Could not calculate estimate.",
                );
              } finally {
                setCalculating(false);
              }
            }}
          >
            {calculating ? "Calculating…" : "Calculate"}
          </button>
          <div className={styles.priceUnavailable}>
            {calculationError ? <p role="alert">{calculationError}</p> : null}
            <p>
              {onCalculate
                ? "Calculate a budgetary estimate from the saved price book and selected specifications."
                : "An organization price book and calculated quote are required."}
            </p>
            <Link href="/settings?tab=pricing">Open pricing settings</Link>
          </div>
        </>
      )}
    </section>
  );
}

function SmallIcon({
  kind,
}: Readonly<{
  kind:
    | "ruler"
    | "download"
    | "calculator"
    | "pencil"
    | "refresh"
    | "eye"
    | "check"
    | "close";
}>) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {kind === "ruler" ? (
        <path d="M3 21 21 3v18zM9 16l2 2m2-6 2 2m2-6 2 2" />
      ) : kind === "download" ? (
        <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
      ) : kind === "calculator" ? (
        <>
          <rect x="5" y="2" width="14" height="20" rx="2" />
          <path d="M8 6h8M8 10h1m3 0h1m3 0h.1M8 14h1m3 0h1m3 0h.1M8 18h1m3 0h1m3 0h.1" />
        </>
      ) : kind === "pencil" ? (
        <path d="M4 20h4l11-11-4-4L4 16v4Zm9-13 4 4" />
      ) : kind === "refresh" ? (
        <>
          <path d="M20 7v5h-5" />
          <path d="M19 12a7 7 0 1 1-2.2-5.1L20 10" />
        </>
      ) : kind === "eye" ? (
        <>
          <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.5" />
        </>
      ) : kind === "check" ? (
        <path d="m5 12 4 4L19 6" />
      ) : (
        <path d="M6 6l12 12M18 6 6 18" />
      )}
    </svg>
  );
}
