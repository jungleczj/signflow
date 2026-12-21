"use client";

import * as React from "react";
import Image from "next/image";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from "react";

import type { MockupAsset } from "../../../src/lib/projects/mockup-read-model";
import type {
  PhotoPoint,
  ProcessPhotoInput,
  SquareUpTransform,
  SurveyPhotoMeasurement,
  SurveyPhotoMeasurementInput,
} from "./survey-photo-dialog";
import styles from "./survey-photo-editor.module.css";

type Mode = "square" | "measure" | "enhance";
type Props = Readonly<{
  titleId: string;
  descriptionId: string;
  photo: MockupAsset;
  originalAssetUrl: string;
  currentProcessingKind?: "ORIGINAL" | "SQUARE_UP" | "ENHANCE";
  mode: Mode;
  measurements: readonly SurveyPhotoMeasurement[];
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onProcess: (input: ProcessPhotoInput) => void;
  onSaveMeasurement: (input: SurveyPhotoMeasurementInput) => void;
  onRemoveMeasurement: (id: string) => void;
  enhancementComparison?: {
    beforeAssetUrl: string;
    afterAssetUrl: string;
  } | null;
  onRestore?: () => void;
  onRestoreSquareUp?: () => void;
}>;

const DEFAULT_TRANSFORM: SquareUpTransform = {
  straightenDegrees: 0,
  vertical: 0,
  horizontal: 0,
  crop: { left: 0, top: 0, right: 1, bottom: 1 },
};
const DEFAULT_LINE = {
  start: { x: 0.25, y: 0.5 },
  end: { x: 0.75, y: 0.5 },
} as const;
type ImageRect = Readonly<{
  x: number;
  y: number;
  width: number;
  height: number;
}>;
type Crop = SquareUpTransform["crop"];
type SquareTool = "straighten" | "vertical" | "horizontal" | "crop";
type CropCorner = "nw" | "ne" | "sw" | "se";
const MIN_CROP_SIZE = 0.1;

export function fitImageRect(
  stageWidth: number,
  stageHeight: number,
  imageWidth: number,
  imageHeight: number,
): ImageRect {
  if (
    stageWidth <= 0 ||
    stageHeight <= 0 ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  const scale = Math.min(stageWidth / imageWidth, stageHeight / imageHeight);
  const width = imageWidth * scale;
  const height = imageHeight * scale;
  return {
    x: (stageWidth - width) / 2,
    y: (stageHeight - height) / 2,
    width,
    height,
  };
}

export function pointInImage(
  clientX: number,
  clientY: number,
  plane: DOMRect,
): PhotoPoint {
  return {
    x: Math.max(0, Math.min(1, (clientX - plane.left) / plane.width)),
    y: Math.max(0, Math.min(1, (clientY - plane.top) / plane.height)),
  };
}

export function comparisonPositionFromPointer(
  clientX: number,
  plane: DOMRect,
): number {
  if (plane.width <= 0) return 50;
  return clamp(((clientX - plane.left) / plane.width) * 100, 0, 100);
}

export function comparisonPositionFromKey(
  current: number,
  key: string,
  shiftKey: boolean,
): number {
  if (key === "Home") return 0;
  if (key === "End") return 100;
  if (key === "ArrowLeft" || key === "ArrowDown")
    return clamp(current - (shiftKey ? 10 : 1), 0, 100);
  if (key === "ArrowRight" || key === "ArrowUp")
    return clamp(current + (shiftKey ? 10 : 1), 0, 100);
  return current;
}

function heading(mode: Mode): string {
  return mode === "square"
    ? "Square Up"
    : mode === "enhance"
      ? "Enhance Photo"
      : "Add a measurement";
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
function precise(value: number) {
  return Number(value.toFixed(4));
}

export function squareUpTransformForPreview(
  transform: SquareUpTransform,
  tool: SquareTool,
): SquareUpTransform {
  return tool === "crop"
    ? { ...transform, crop: DEFAULT_TRANSFORM.crop }
    : transform;
}

type Matrix3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
export type SquareUpPreviewGeometry = Readonly<{
  matrix: Matrix3;
  sourceClipPolygon: readonly [PhotoPoint, PhotoPoint, PhotoPoint, PhotoPoint];
  cssTransform: string;
  cssClipPath: string;
}>;

function multiplyMatrix3(a: Matrix3, b: Matrix3): Matrix3 {
  const output = Array.from({ length: 9 }, () => 0);
  for (let row = 0; row < 3; row += 1) {
    for (let column = 0; column < 3; column += 1) {
      output[row * 3 + column] = [0, 1, 2].reduce(
        (sum, index) => sum + a[row * 3 + index] * b[index * 3 + column],
        0,
      );
    }
  }
  return output as unknown as Matrix3;
}

function invertMatrix3(matrix: Matrix3): Matrix3 {
  const [a, b, c, d, e, f, g, h, i] = matrix;
  const determinant =
    a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
  if (Math.abs(determinant) < 1e-10)
    throw new Error("Square Up preview is degenerate");
  return [
    (e * i - f * h) / determinant,
    (c * h - b * i) / determinant,
    (b * f - c * e) / determinant,
    (f * g - d * i) / determinant,
    (a * i - c * g) / determinant,
    (c * d - a * f) / determinant,
    (d * h - e * g) / determinant,
    (b * g - a * h) / determinant,
    (a * e - b * d) / determinant,
  ];
}

function unitSquareToQuadrilateral(
  points: readonly [PhotoPoint, PhotoPoint, PhotoPoint, PhotoPoint],
): Matrix3 {
  const unit = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ] as const;
  const augmented: number[][] = [];
  points.forEach((point, index) => {
    const [u, v] = unit[index];
    augmented.push([u, v, 1, 0, 0, 0, -point.x * u, -point.x * v, point.x]);
    augmented.push([0, 0, 0, u, v, 1, -point.y * u, -point.y * v, point.y]);
  });
  for (let column = 0; column < 8; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < 8; row += 1) {
      if (Math.abs(augmented[row][column]) > Math.abs(augmented[pivot][column]))
        pivot = row;
    }
    if (Math.abs(augmented[pivot][column]) < 1e-10)
      throw new Error("Square Up preview is degenerate");
    [augmented[pivot], augmented[column]] = [
      augmented[column],
      augmented[pivot],
    ];
    const scale = augmented[column][column];
    for (let index = column; index <= 8; index += 1)
      augmented[column][index] /= scale;
    for (let row = 0; row < 8; row += 1) {
      if (row === column) continue;
      const factor = augmented[row][column];
      for (let index = column; index <= 8; index += 1)
        augmented[row][index] -= factor * augmented[column][index];
    }
  }
  return [
    augmented[0][8],
    augmented[1][8],
    augmented[2][8],
    augmented[3][8],
    augmented[4][8],
    augmented[5][8],
    augmented[6][8],
    augmented[7][8],
    1,
  ];
}

function transformPoint(matrix: Matrix3, point: PhotoPoint): PhotoPoint {
  const denominator = matrix[6] * point.x + matrix[7] * point.y + matrix[8];
  return {
    x: (matrix[0] * point.x + matrix[1] * point.y + matrix[2]) / denominator,
    y: (matrix[3] * point.x + matrix[4] * point.y + matrix[5]) / denominator,
  };
}

export function projectSquareUpPreviewPoint(
  geometry: Pick<SquareUpPreviewGeometry, "matrix">,
  point: PhotoPoint,
): PhotoPoint {
  return transformPoint(geometry.matrix, point);
}

export function squareUpPreviewGeometry(
  transform: SquareUpTransform,
  width: number,
  height: number,
): SquareUpPreviewGeometry {
  const safeWidth = Math.max(width, 1);
  const safeHeight = Math.max(height, 1);
  const top = Math.max(transform.vertical, 0) * 0.33;
  const bottom = Math.max(-transform.vertical, 0) * 0.33;
  const left = Math.max(transform.horizontal, 0) * 0.33;
  const right = Math.max(-transform.horizontal, 0) * 0.33;
  const perspectiveSource: [PhotoPoint, PhotoPoint, PhotoPoint, PhotoPoint] = [
    { x: top, y: left },
    { x: 1 - top, y: right },
    { x: 1 - bottom, y: 1 - right },
    { x: bottom, y: 1 - left },
  ];
  const radians = (transform.straightenDegrees * Math.PI) / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  const ratio = safeHeight / safeWidth;
  const rotation: Matrix3 = [
    cosine,
    -sine * ratio,
    (1 - cosine + sine * ratio) / 2,
    sine / ratio,
    cosine,
    (1 - cosine - sine / ratio) / 2,
    0,
    0,
    1,
  ];
  const cropWidth = transform.crop.right - transform.crop.left;
  const cropHeight = transform.crop.bottom - transform.crop.top;
  const crop: Matrix3 = [
    1 / cropWidth,
    0,
    -transform.crop.left / cropWidth,
    0,
    1 / cropHeight,
    -transform.crop.top / cropHeight,
    0,
    0,
    1,
  ];
  const matrix = multiplyMatrix3(
    crop,
    multiplyMatrix3(
      invertMatrix3(unitSquareToQuadrilateral(perspectiveSource)),
      rotation,
    ),
  );
  const inverse = invertMatrix3(matrix);
  const sourceClipPolygon = (
    [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ] as const
  ).map((point) => transformPoint(inverse, point)) as unknown as [
    PhotoPoint,
    PhotoPoint,
    PhotoPoint,
    PhotoPoint,
  ];
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = matrix;
  const cssValues = [
    m00,
    (safeHeight / safeWidth) * m10,
    0,
    m20 / safeWidth,
    (safeWidth / safeHeight) * m01,
    m11,
    0,
    m21 / safeHeight,
    0,
    0,
    1,
    0,
    safeWidth * m02,
    safeHeight * m12,
    0,
    m22,
  ];
  return {
    matrix,
    sourceClipPolygon,
    cssTransform: `matrix3d(${cssValues.map((value) => Number(value.toFixed(10))).join(",")})`,
    cssClipPath: `polygon(${sourceClipPolygon.map((point) => `${point.x * 100}% ${point.y * 100}%`).join(",")})`,
  };
}

export function cropFromDrag(start: PhotoPoint, end: PhotoPoint): Crop {
  let left = clamp(Math.min(start.x, end.x), 0, 1);
  let top = clamp(Math.min(start.y, end.y), 0, 1);
  let right = clamp(Math.max(start.x, end.x), 0, 1);
  let bottom = clamp(Math.max(start.y, end.y), 0, 1);
  if (right - left < MIN_CROP_SIZE) {
    right = Math.min(1, left + MIN_CROP_SIZE);
    left = Math.max(0, right - MIN_CROP_SIZE);
  }
  if (bottom - top < MIN_CROP_SIZE) {
    bottom = Math.min(1, top + MIN_CROP_SIZE);
    top = Math.max(0, bottom - MIN_CROP_SIZE);
  }
  return {
    left: precise(left),
    top: precise(top),
    right: precise(right),
    bottom: precise(bottom),
  };
}

export function resizeCropFromCorner(
  crop: Crop,
  corner: CropCorner,
  point: PhotoPoint,
): Crop {
  const next = { ...crop };
  if (corner.includes("n"))
    next.top = precise(clamp(point.y, 0, crop.bottom - MIN_CROP_SIZE));
  if (corner.includes("s"))
    next.bottom = precise(clamp(point.y, crop.top + MIN_CROP_SIZE, 1));
  if (corner.includes("w"))
    next.left = precise(clamp(point.x, 0, crop.right - MIN_CROP_SIZE));
  if (corner.includes("e"))
    next.right = precise(clamp(point.x, crop.left + MIN_CROP_SIZE, 1));
  return next;
}

export function nudgeCropCorner(
  crop: Crop,
  corner: CropCorner,
  key: string,
): Crop {
  const point = {
    x: corner.includes("w") ? crop.left : crop.right,
    y: corner.includes("n") ? crop.top : crop.bottom,
  };
  const step = 0.01;
  if (key === "ArrowLeft") point.x -= step;
  else if (key === "ArrowRight") point.x += step;
  else if (key === "ArrowUp") point.y -= step;
  else if (key === "ArrowDown") point.y += step;
  else return crop;
  return resizeCropFromCorner(crop, corner, point);
}

export function nudgeCrop(crop: Crop, key: string, resize: boolean): Crop {
  const step = 0.01;
  if (resize) {
    if (key === "ArrowLeft")
      return {
        ...crop,
        right: precise(clamp(crop.right - step, crop.left + MIN_CROP_SIZE, 1)),
      };
    if (key === "ArrowRight")
      return {
        ...crop,
        right: precise(clamp(crop.right + step, crop.left + MIN_CROP_SIZE, 1)),
      };
    if (key === "ArrowUp")
      return {
        ...crop,
        bottom: precise(clamp(crop.bottom - step, crop.top + MIN_CROP_SIZE, 1)),
      };
    if (key === "ArrowDown")
      return {
        ...crop,
        bottom: precise(clamp(crop.bottom + step, crop.top + MIN_CROP_SIZE, 1)),
      };
    return crop;
  }
  const width = crop.right - crop.left;
  const height = crop.bottom - crop.top;
  if (key === "ArrowLeft" || key === "ArrowRight") {
    const left = precise(
      clamp(crop.left + (key === "ArrowLeft" ? -step : step), 0, 1 - width),
    );
    return { ...crop, left, right: precise(left + width) };
  }
  if (key === "ArrowUp" || key === "ArrowDown") {
    const top = precise(
      clamp(crop.top + (key === "ArrowUp" ? -step : step), 0, 1 - height),
    );
    return { ...crop, top, bottom: precise(top + height) };
  }
  return crop;
}

export function SurveyPhotoEditor({
  titleId,
  descriptionId,
  photo,
  currentProcessingKind = "ORIGINAL",
  mode,
  measurements,
  busy,
  error,
  onBack,
  onProcess,
  onSaveMeasurement,
  onRemoveMeasurement,
  enhancementComparison = null,
  onRestore,
  onRestoreSquareUp,
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const firstControl = useRef<HTMLButtonElement>(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [naturalSize, setNaturalSize] = useState({
    width: photo.widthPixels ?? 0,
    height: photo.heightPixels ?? 0,
  });
  const [transform, setTransform] =
    useState<SquareUpTransform>(DEFAULT_TRANSFORM);
  const [squareTool, setSquareTool] = useState<SquareTool>("straighten");
  const [cropDragStart, setCropDragStart] = useState<PhotoPoint | null>(null);
  const [cropResizeCorner, setCropResizeCorner] = useState<CropCorner | null>(
    null,
  );
  const [previewOriginal, setPreviewOriginal] = useState(false);
  const [comparisonPosition, setComparisonPosition] = useState(50);
  const [comparisonDragging, setComparisonDragging] = useState(false);
  const [line, setLine] = useState<{ start: PhotoPoint; end: PhotoPoint }>(
    DEFAULT_LINE,
  );
  const [dragging, setDragging] = useState<"start" | "end" | null>(null);
  const [drawingLine, setDrawingLine] = useState(false);
  const [released, setReleased] = useState(false);
  const [lineVisible, setLineVisible] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dimension, setDimension] = useState<"WIDTH" | "HEIGHT">("WIDTH");
  const [unit, setUnit] = useState<"IN" | "CM">("IN");
  const [length, setLength] = useState("");
  const [notes, setNotes] = useState("");
  const [core, setCore] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const formId = useId();
  const cropHelpId = useId();

  useEffect(() => {
    firstControl.current?.focus();
  }, [mode]);
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(() =>
      setStageSize({ width: stage.clientWidth, height: stage.clientHeight }),
    );
    observer.observe(stage);
    setStageSize({ width: stage.clientWidth, height: stage.clientHeight });
    return () => observer.disconnect();
  }, [mode]);
  useEffect(() => {
    setNaturalSize({
      width: photo.widthPixels ?? 0,
      height: photo.heightPixels ?? 0,
    });
  }, [photo.id, photo.widthPixels, photo.heightPixels]);

  const imageRect = fitImageRect(
    stageSize.width,
    stageSize.height,
    naturalSize.width,
    naturalSize.height,
  );
  const lineDeltaX = (line.end.x - line.start.x) * imageRect.width;
  const lineDeltaY = (line.end.y - line.start.y) * imageRect.height;
  const previewGeometry = squareUpPreviewGeometry(
    squareUpTransformForPreview(transform, squareTool),
    imageRect.width,
    imageRect.height,
  );
  const previewStyle = previewOriginal
    ? undefined
    : {
        transform: previewGeometry.cssTransform,
        transformOrigin: "0 0",
        clipPath: previewGeometry.cssClipPath,
      };

  function updateComparison(event: PointerEvent<HTMLDivElement>) {
    if (!planeRef.current) return;
    setComparisonPosition(
      comparisonPositionFromPointer(
        event.clientX,
        planeRef.current.getBoundingClientRect(),
      ),
    );
  }

  function startCropDrag(event: PointerEvent<HTMLDivElement>) {
    if (busy || squareTool !== "crop" || !planeRef.current) return;
    event.preventDefault();
    const point = pointInImage(
      event.clientX,
      event.clientY,
      planeRef.current.getBoundingClientRect(),
    );
    event.currentTarget.setPointerCapture(event.pointerId);
    setCropDragStart(point);
    setTransform((current) => ({
      ...current,
      crop: cropFromDrag(point, point),
    }));
  }
  function moveCropDrag(event: PointerEvent<HTMLDivElement>) {
    if (!cropDragStart || !planeRef.current) return;
    const point = pointInImage(
      event.clientX,
      event.clientY,
      planeRef.current.getBoundingClientRect(),
    );
    setTransform((current) => ({
      ...current,
      crop: cropFromDrag(cropDragStart, point),
    }));
  }
  function endCropDrag(event: PointerEvent<HTMLDivElement>) {
    if (!cropDragStart) return;
    moveCropDrag(event);
    setCropDragStart(null);
  }
  function startCropResize(
    corner: CropCorner,
    event: PointerEvent<HTMLButtonElement>,
  ) {
    if (busy) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setCropResizeCorner(corner);
  }
  function moveCropResize(event: PointerEvent<HTMLButtonElement>) {
    if (!cropResizeCorner || !planeRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    const point = pointInImage(
      event.clientX,
      event.clientY,
      planeRef.current.getBoundingClientRect(),
    );
    setTransform((current) => ({
      ...current,
      crop: resizeCropFromCorner(current.crop, cropResizeCorner, point),
    }));
  }
  function endCropResize(event: PointerEvent<HTMLButtonElement>) {
    if (!cropResizeCorner) return;
    moveCropResize(event);
    setCropResizeCorner(null);
  }
  function handleCropCornerKeys(
    corner: CropCorner,
    event: KeyboardEvent<HTMLButtonElement>,
  ) {
    if (busy || !event.key.startsWith("Arrow")) return;
    event.preventDefault();
    event.stopPropagation();
    setTransform((current) => ({
      ...current,
      crop: nudgeCropCorner(current.crop, corner, event.key),
    }));
  }
  function handleCropKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (busy || !event.key.startsWith("Arrow")) return;
    event.preventDefault();
    setTransform((current) => ({
      ...current,
      crop: nudgeCrop(current.crop, event.key, event.shiftKey),
    }));
  }

  function startDrag(
    which: "start" | "end",
    event: PointerEvent<HTMLButtonElement>,
  ) {
    if (busy) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(which);
    setReleased(false);
  }
  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!dragging || !planeRef.current) return;
    const point = pointInImage(
      event.clientX,
      event.clientY,
      planeRef.current.getBoundingClientRect(),
    );
    setLine((current) => ({ ...current, [dragging]: point }));
  }
  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (!dragging) return;
    if (planeRef.current) {
      const point = pointInImage(
        event.clientX,
        event.clientY,
        planeRef.current.getBoundingClientRect(),
      );
      setLine((current) => ({ ...current, [dragging]: point }));
    }
    setDragging(null);
    setReleased(true);
  }
  function startLineDraw(event: PointerEvent<HTMLDivElement>) {
    if (mode !== "measure" || busy || formOpen || !planeRef.current) return;
    const target = event.target as HTMLElement;
    if (target.closest("button, details, [role='dialog']")) return;
    event.preventDefault();
    const point = pointInImage(
      event.clientX,
      event.clientY,
      planeRef.current.getBoundingClientRect(),
    );
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedId(null);
    setLine({ start: point, end: point });
    setLineVisible(true);
    setDrawingLine(true);
    setReleased(false);
    setLength("");
    setNotes("");
    setCore(false);
  }
  function moveLineDraw(event: PointerEvent<HTMLDivElement>) {
    if (!drawingLine || !planeRef.current) return;
    const point = pointInImage(
      event.clientX,
      event.clientY,
      planeRef.current.getBoundingClientRect(),
    );
    setLine((current) => ({ ...current, end: point }));
  }
  function endLineDraw(event: PointerEvent<HTMLDivElement>) {
    if (!drawingLine || !planeRef.current) return;
    const point = pointInImage(
      event.clientX,
      event.clientY,
      planeRef.current.getBoundingClientRect(),
    );
    const next = { ...line, end: point };
    const pixelDistance = Math.hypot(
      (next.end.x - next.start.x) * imageRect.width,
      (next.end.y - next.start.y) * imageRect.height,
    );
    setLine(next);
    setLineVisible(pixelDistance >= 2);
    setReleased(pixelDistance >= 2);
    setDrawingLine(false);
  }
  function nudge(
    which: "start" | "end",
    event: KeyboardEvent<HTMLButtonElement>,
  ) {
    const delta = event.shiftKey ? 0.02 : 0.005;
    const movement = {
      ArrowLeft: { x: -delta, y: 0 },
      ArrowRight: { x: delta, y: 0 },
      ArrowUp: { x: 0, y: -delta },
      ArrowDown: { x: 0, y: delta },
    }[event.key];
    if (!movement) return;
    event.preventDefault();
    setLine((current) => ({
      ...current,
      [which]: {
        x: clamp(current[which].x + movement.x, 0, 1),
        y: clamp(current[which].y + movement.y, 0, 1),
      },
    }));
    setReleased(true);
  }
  function openMeasurement(measurement?: SurveyPhotoMeasurement) {
    if (measurement) {
      selectMeasurement(measurement);
    } else {
      setSelectedId(null);
      setLength("");
      setNotes("");
      setCore(false);
      setLineVisible(true);
      setReleased(true);
    }
    setFormError(null);
    setConfirmDelete(false);
    setFormOpen(true);
  }
  function selectMeasurement(measurement: SurveyPhotoMeasurement) {
    setSelectedId(measurement.id);
    setLine({ start: measurement.start, end: measurement.end });
    setDimension(measurement.dimension);
    setUnit(measurement.unit);
    setLength(String(measurement.length));
    setNotes(measurement.notes);
    setCore(measurement.core);
    setLineVisible(true);
    setReleased(true);
    setFormOpen(false);
    setFormError(null);
    setConfirmDelete(false);
  }
  function reopenMeasurement() {
    setFormError(null);
    setConfirmDelete(false);
    setFormOpen(true);
  }
  function removeLine() {
    const savedMeasurement = selectedId
      ? measurements.find((measurement) => measurement.id === selectedId)
      : undefined;
    if (savedMeasurement) {
      openMeasurement(savedMeasurement);
      setConfirmDelete(true);
      return;
    }
    setLineVisible(false);
    setReleased(false);
  }
  function saveMeasurement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const numericLength = Number(length);
    const pixelDistance = Math.hypot(
      (line.end.x - line.start.x) * naturalSize.width,
      (line.end.y - line.start.y) * naturalSize.height,
    );
    if (!Number.isFinite(numericLength) || numericLength <= 0) {
      setFormError("Enter a length greater than zero.");
      return;
    }
    if (pixelDistance < 2) {
      setFormError("Move the line endpoints farther apart before saving.");
      return;
    }
    setFormError(null);
    onSaveMeasurement({
      photoVersionId: photo.id,
      start: line.start,
      end: line.end,
      dimension,
      length: numericLength,
      unit,
      notes: notes.trim(),
      core,
      ...(selectedId ? { replacesMeasurementId: selectedId } : {}),
    });
  }
  function resetSquareUp() {
    const hasLocalAdjustments =
      transform.straightenDegrees !== 0 ||
      transform.vertical !== 0 ||
      transform.horizontal !== 0 ||
      transform.crop.left !== 0 ||
      transform.crop.top !== 0 ||
      transform.crop.right !== 1 ||
      transform.crop.bottom !== 1;
    if (hasLocalAdjustments || currentProcessingKind !== "SQUARE_UP") {
      setTransform(DEFAULT_TRANSFORM);
      return;
    }
    onRestoreSquareUp?.();
  }
  return (
    <div className={styles.editor}>
      <header className={`${styles.header} ${styles.canvasHeader}`}>
        <button
          ref={firstControl}
          type="button"
          disabled={busy}
          onClick={onBack}
          aria-label="Back to photo details"
        >
          ← Back
        </button>
        <div>
          <h2 id={titleId}>{heading(mode)}</h2>
          <p id={descriptionId}>
            {mode === "measure"
              ? "Drag on the photo to draw a reference line, then enter its real size."
              : mode === "square"
                ? "Adjust the photo and apply a new version."
                : "Review the original and an enhanced preview before applying."}
          </p>
        </div>
        {mode === "square" ? (
          <button
            type="button"
            className={styles.headerApply}
            data-square-up-apply
            disabled={busy}
            onClick={() => onProcess({ operation: "SQUARE_UP", transform })}
          >
            {busy ? "Applying…" : "Apply"}
          </button>
        ) : (
          <button type="button" disabled={busy} onClick={onBack}>
            {mode === "measure" ? "Done" : "Cancel"}
          </button>
        )}
      </header>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div
        className={`${styles.layout} ${styles.canvasLayout} ${mode === "square" ? styles.squareLayout : mode === "enhance" ? styles.enhanceLayout : styles.measureLayout}`}
      >
        <div ref={stageRef} className={styles.stage}>
          {(imageRect.width > 0 && imageRect.height > 0) ||
          (mode === "enhance" && !!enhancementComparison) ? (
            <div
              ref={planeRef}
              data-testid="survey-photo-image-plane"
              className={`${styles.imagePlane} ${imageRect.width === 0 ? styles.unmeasuredPlane : ""}`}
              style={
                imageRect.width > 0
                  ? {
                      left: imageRect.x,
                      top: imageRect.y,
                      width: imageRect.width,
                      height: imageRect.height,
                    }
                  : { inset: 0 }
              }
              onPointerDown={startLineDraw}
              onPointerMove={moveLineDraw}
              onPointerUp={endLineDraw}
              onPointerCancel={() => {
                if (!drawingLine) return;
                setDrawingLine(false);
                setLineVisible(false);
                setReleased(false);
              }}
            >
              {mode === "enhance" && enhancementComparison ? (
                <div className={styles.comparisonImage}>
                  <Image
                    unoptimized
                    fill
                    sizes="100vw"
                    src={enhancementComparison.beforeAssetUrl}
                    alt="Before enhancement"
                  />
                  <div
                    className={styles.comparisonAfter}
                    style={{ clipPath: `inset(0 0 0 ${comparisonPosition}%)` }}
                  >
                    <Image
                      unoptimized
                      fill
                      sizes="100vw"
                      src={enhancementComparison.afterAssetUrl}
                      alt="After enhancement"
                      onLoad={(event) =>
                        setNaturalSize({
                          width: event.currentTarget.naturalWidth,
                          height: event.currentTarget.naturalHeight,
                        })
                      }
                    />
                  </div>
                </div>
              ) : (
                <div
                  className={styles.imageTransform}
                  style={mode === "square" ? previewStyle : undefined}
                >
                  <Image
                    unoptimized
                    fill
                    sizes="100vw"
                    src={photo.assetUrl}
                    alt="Survey photo being edited"
                    onLoad={(event) =>
                      setNaturalSize({
                        width: event.currentTarget.naturalWidth,
                        height: event.currentTarget.naturalHeight,
                      })
                    }
                  />
                </div>
              )}
              {mode === "enhance" && enhancementComparison ? (
                <div
                  className={styles.comparisonDivider}
                  role="slider"
                  tabIndex={busy ? -1 : 0}
                  aria-label="Before and after enhancement comparison"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(comparisonPosition)}
                  aria-valuetext={`${Math.round(comparisonPosition)} percent before enhancement`}
                  aria-orientation="horizontal"
                  style={{ left: `${comparisonPosition}%` }}
                  onPointerDown={(event) => {
                    if (busy) return;
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    setComparisonDragging(true);
                    updateComparison(event);
                  }}
                  onPointerMove={(event) => {
                    if (comparisonDragging) updateComparison(event);
                  }}
                  onPointerUp={(event) => {
                    if (!comparisonDragging) return;
                    updateComparison(event);
                    setComparisonDragging(false);
                  }}
                  onPointerCancel={() => setComparisonDragging(false)}
                  onKeyDown={(event) => {
                    if (busy) return;
                    const next = comparisonPositionFromKey(
                      comparisonPosition,
                      event.key,
                      event.shiftKey,
                    );
                    if (
                      next === comparisonPosition &&
                      !["Home", "End"].includes(event.key)
                    )
                      return;
                    event.preventDefault();
                    setComparisonPosition(next);
                  }}
                >
                  <span aria-hidden="true" />
                </div>
              ) : null}
              {mode === "square" && squareTool !== "crop" ? (
                <div className={styles.grid} aria-hidden="true" />
              ) : null}
              {mode === "square" && squareTool === "crop" ? (
                <div
                  className={styles.cropViewport}
                  onPointerDown={startCropDrag}
                  onPointerMove={moveCropDrag}
                  onPointerUp={endCropDrag}
                  onPointerCancel={() => setCropDragStart(null)}
                >
                  <span id={cropHelpId} className={styles.srOnly}>
                    Drag on the image to select a crop. Use arrow keys to move
                    the selection, or Shift and arrow keys to resize it.
                  </span>
                  <div
                    className={styles.cropSelection}
                    data-testid="survey-crop-selection"
                    role="group"
                    tabIndex={0}
                    aria-label="Crop selection"
                    aria-describedby={cropHelpId}
                    onKeyDown={handleCropKeys}
                    style={{
                      left: `${transform.crop.left * 100}%`,
                      top: `${transform.crop.top * 100}%`,
                      width: `${(transform.crop.right - transform.crop.left) * 100}%`,
                      height: `${(transform.crop.bottom - transform.crop.top) * 100}%`,
                    }}
                  >
                    <span className={styles.cropGrid} aria-hidden="true" />
                    {(["nw", "ne", "sw", "se"] as const).map((corner) => (
                      <button
                        key={corner}
                        type="button"
                        className={styles.cropCorner}
                        data-corner={corner}
                        aria-label={`Resize crop from ${corner.toUpperCase()} corner`}
                        disabled={busy}
                        onPointerDown={(event) =>
                          startCropResize(corner, event)
                        }
                        onPointerMove={moveCropResize}
                        onPointerUp={endCropResize}
                        onPointerCancel={() => setCropResizeCorner(null)}
                        onKeyDown={(event) =>
                          handleCropCornerKeys(corner, event)
                        }
                      />
                    ))}
                  </div>
                </div>
              ) : null}
              {mode === "measure"
                ? measurements
                    .filter(
                      (measurement) =>
                        !(lineVisible && measurement.id === selectedId),
                    )
                    .map((measurement) => {
                      const deltaX =
                        (measurement.end.x - measurement.start.x) *
                        imageRect.width;
                      const deltaY =
                        (measurement.end.y - measurement.start.y) *
                        imageRect.height;
                      return (
                        <React.Fragment key={measurement.id}>
                          <div
                            className={`${styles.measureSegment} ${styles.savedMeasureSegment}`}
                            data-testid="survey-saved-measurement-line"
                            aria-hidden="true"
                            style={{
                              left: `${measurement.start.x * 100}%`,
                              top: `${measurement.start.y * 100}%`,
                              width: Math.hypot(deltaX, deltaY),
                              transform: `translateY(-50%) rotate(${Math.atan2(deltaY, deltaX)}rad)`,
                            }}
                          />
                          <button
                            type="button"
                            className={styles.savedMeasureHitbox}
                            aria-label={`Select ${measurement.dimension === "WIDTH" ? "width" : "height"} measurement line ${measurement.length} ${measurement.unit === "CM" ? "centimeters" : "inches"}`}
                            style={{
                              left: `${measurement.start.x * 100}%`,
                              top: `${measurement.start.y * 100}%`,
                              width: Math.hypot(deltaX, deltaY),
                              transform: `translateY(-50%) rotate(${Math.atan2(deltaY, deltaX)}rad)`,
                            }}
                            onClick={() => selectMeasurement(measurement)}
                          />
                          <button
                            type="button"
                            className={styles.savedMeasurementLabel}
                            aria-label={`Edit ${measurement.dimension === "WIDTH" ? "width" : "height"} measurement ${measurement.length} ${measurement.unit === "CM" ? "centimeters" : "inches"}`}
                            style={{
                              left: `${((measurement.start.x + measurement.end.x) / 2) * 100}%`,
                              top: `${((measurement.start.y + measurement.end.y) / 2) * 100}%`,
                            }}
                            onClick={() => selectMeasurement(measurement)}
                          >
                            {measurement.dimension === "WIDTH"
                              ? "Width"
                              : "Height"}{" "}
                            · {measurement.length}{" "}
                            {measurement.unit === "CM" ? "cm" : "in"}
                          </button>
                        </React.Fragment>
                      );
                    })
                : null}
              {mode === "measure" && lineVisible ? (
                <>
                  <div
                    className={styles.measureSegment}
                    data-testid="survey-measurement-line"
                    aria-hidden="true"
                    style={{
                      left: `${line.start.x * 100}%`,
                      top: `${line.start.y * 100}%`,
                      width: Math.hypot(lineDeltaX, lineDeltaY),
                      transform: `translateY(-50%) rotate(${Math.atan2(lineDeltaY, lineDeltaX)}rad)`,
                    }}
                  />
                  {(["start", "end"] as const).map((which) => (
                    <button
                      key={which}
                      type="button"
                      className={styles.endpoint}
                      style={{
                        left: `${line[which].x * 100}%`,
                        top: `${line[which].y * 100}%`,
                      }}
                      aria-label={`${which === "start" ? "Start" : "End"} of measurement line. Use arrow keys to move.`}
                      disabled={busy}
                      onPointerDown={(event) => startDrag(which, event)}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={() => {
                        setDragging(null);
                        setReleased(true);
                      }}
                      onKeyDown={(event) => nudge(which, event)}
                    />
                  ))}
                  {dragging ? (
                    <div
                      className={styles.loupe}
                      aria-hidden="true"
                      style={{
                        left: `${line[dragging].x * 100}%`,
                        top: `${line[dragging].y * 100}%`,
                        backgroundImage: `url(${JSON.stringify(photo.assetUrl)})`,
                        backgroundSize: `${imageRect.width * 3}px ${imageRect.height * 3}px`,
                        backgroundPosition: `${64 - line[dragging].x * imageRect.width * 3}px ${64 - line[dragging].y * imageRect.height * 3}px`,
                      }}
                    >
                      <span />
                    </div>
                  ) : null}
                  {released && !dragging && !formOpen ? (
                    <div
                      className={styles.lineActions}
                      style={{
                        left: `${((line.start.x + line.end.x) / 2) * 100}%`,
                        top: `${clamp(Math.max(line.start.y, line.end.y) * 100 + 5, 8, 90)}%`,
                      }}
                    >
                      <button type="button" onClick={reopenMeasurement}>
                        Edit size
                      </button>
                      <button type="button" onClick={removeLine}>
                        Delete line
                      </button>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>
          ) : (
            <Image
              unoptimized
              fill
              sizes="100vw"
              src={photo.assetUrl}
              alt="Survey photo being edited"
              className={styles.loadingImage}
              onLoad={(event) =>
                setNaturalSize({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
            />
          )}
        </div>

        <aside
          className={`${styles.controls} ${mode === "square" ? styles.squareDock : mode === "measure" ? styles.measureOverlay : styles.enhanceDock}`}
          aria-label={`${heading(mode)} controls`}
        >
          {mode === "square" ? (
            <>
              <div
                className={styles.squareTabs}
                role="group"
                aria-label="Square Up tools"
              >
                {(
                  ["straighten", "vertical", "horizontal", "crop"] as const
                ).map((tool) => (
                  <button
                    key={tool}
                    type="button"
                    aria-pressed={squareTool === tool}
                    disabled={busy}
                    onClick={() => setSquareTool(tool)}
                  >
                    {tool === "straighten"
                      ? "⟳"
                      : tool === "vertical"
                        ? "↕"
                        : tool === "horizontal"
                          ? "↔"
                          : "⌗"}
                    <span>
                      {tool === "crop"
                        ? "Crop"
                        : tool[0].toUpperCase() + tool.slice(1)}
                    </span>
                  </button>
                ))}
              </div>
              {squareTool !== "crop" ? (
                <label className={styles.squareSlider}>
                  <input
                    type="range"
                    aria-label={`${squareTool === "straighten" ? "Straighten" : squareTool === "vertical" ? "Vertical" : "Horizontal"} adjustment`}
                    min={squareTool === "straighten" ? -30 : -1}
                    max={squareTool === "straighten" ? 30 : 1}
                    step={squareTool === "straighten" ? 0.1 : 0.01}
                    value={
                      transform[
                        squareTool === "straighten"
                          ? "straightenDegrees"
                          : squareTool
                      ]
                    }
                    disabled={busy}
                    onChange={(event) =>
                      setTransform((current) => ({
                        ...current,
                        [squareTool === "straighten"
                          ? "straightenDegrees"
                          : squareTool]: Number(event.target.value),
                      }))
                    }
                  />
                </label>
              ) : null}
              <div className={styles.squareActions}>
                <button
                  type="button"
                  aria-pressed={previewOriginal}
                  disabled={busy}
                  onClick={() => setPreviewOriginal(!previewOriginal)}
                >
                  {previewOriginal ? "Show adjusted" : "Show original"}
                </button>
                <output className={styles.squareValue} aria-live="polite">
                  {squareTool === "crop"
                    ? `${Math.round((transform.crop.right - transform.crop.left) * 100)}% × ${Math.round((transform.crop.bottom - transform.crop.top) * 100)}%`
                    : squareTool === "straighten"
                      ? `${transform.straightenDegrees.toFixed(1)}°`
                      : transform[squareTool].toFixed(2)}
                </output>
                <button type="button" disabled={busy} onClick={resetSquareUp}>
                  {squareTool === "crop"
                    ? "Reset crop and adjustments"
                    : "Reset"}
                </button>
              </div>
            </>
          ) : null}
          {mode === "enhance" ? (
            <>
              {enhancementComparison ? (
                <p className={styles.compareHint}>
                  Drag the divider to compare before and after.
                </p>
              ) : null}
              <div className={styles.enhanceActions}>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => onProcess({ operation: "ENHANCE" })}
                >
                  {busy ? "Enhancing…" : "Enhance Photo"}
                </button>
                <button
                  type="button"
                  disabled={busy || !enhancementComparison || !onRestore}
                  onClick={onRestore}
                >
                  Restore
                </button>
              </div>
            </>
          ) : null}
          {mode === "measure" ? (
            <>
              {!formOpen && (!lineVisible || measurements.length > 0) ? (
                <div className={styles.measureTools}>
                  {!lineVisible ? (
                    <span className={styles.drawHint}>
                      Drag on the photo to add a measurement line
                    </span>
                  ) : null}
                  {measurements.length ? (
                    <details className={styles.savedList}>
                      <summary>
                        Saved measurements ({measurements.length})
                      </summary>
                      {measurements.map((measurement) => (
                        <button
                          type="button"
                          key={measurement.id}
                          onClick={() => openMeasurement(measurement)}
                        >
                          {measurement.dimension === "WIDTH"
                            ? "Width"
                            : "Height"}{" "}
                          · {measurement.length}{" "}
                          {measurement.unit === "CM" ? "cm" : "in"}
                        </button>
                      ))}
                    </details>
                  ) : null}
                </div>
              ) : null}
              {formOpen ? (
                <form
                  className={styles.measurementForm}
                  onSubmit={saveMeasurement}
                >
                  <h4>Edit Measurement</h4>
                  <fieldset>
                    <legend>Unit</legend>
                    <label>
                      <input
                        type="radio"
                        name={`${formId}-unit`}
                        checked={unit === "IN"}
                        onChange={() => setUnit("IN")}
                      />{" "}
                      Imperial (in)
                    </label>
                    <label>
                      <input
                        type="radio"
                        name={`${formId}-unit`}
                        checked={unit === "CM"}
                        onChange={() => setUnit("CM")}
                      />{" "}
                      Metric (cm)
                    </label>
                  </fieldset>
                  <fieldset>
                    <legend>Dimension</legend>
                    <label>
                      <input
                        type="radio"
                        name={`${formId}-dimension`}
                        checked={dimension === "WIDTH"}
                        onChange={() => setDimension("WIDTH")}
                      />{" "}
                      Width
                    </label>
                    <label>
                      <input
                        type="radio"
                        name={`${formId}-dimension`}
                        checked={dimension === "HEIGHT"}
                        onChange={() => setDimension("HEIGHT")}
                      />{" "}
                      Height
                    </label>
                  </fieldset>
                  <label htmlFor={`${formId}-length`}>
                    Measured length ({unit === "IN" ? "in" : "cm"})
                  </label>
                  <input
                    id={`${formId}-length`}
                    type="number"
                    inputMode="decimal"
                    min="0.001"
                    step="any"
                    required
                    value={length}
                    onChange={(event) => setLength(event.target.value)}
                  />
                  <label htmlFor={`${formId}-notes`}>Description</label>
                  <textarea
                    id={`${formId}-notes`}
                    rows={2}
                    maxLength={2000}
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                  />
                  <label className={styles.core}>
                    <input
                      type="checkbox"
                      checked={core}
                      onChange={(event) => setCore(event.target.checked)}
                    />{" "}
                    Core Measurement
                  </label>
                  {formError ? (
                    <p className={styles.error} role="alert">
                      {formError}
                    </p>
                  ) : null}
                  <div className={styles.formActions}>
                    <button type="button" onClick={() => setFormOpen(false)}>
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className={styles.primary}
                      disabled={busy}
                    >
                      {busy ? "Saving…" : "Save"}
                    </button>
                  </div>
                  {selectedId ? (
                    confirmDelete ? (
                      <div className={styles.deleteConfirm}>
                        <span>Remove this saved measurement?</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onRemoveMeasurement(selectedId)}
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className={styles.danger}
                        onClick={() => setConfirmDelete(true)}
                      >
                        Remove measurement
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setFormOpen(false);
                        setLineVisible(false);
                      }}
                    >
                      Remove draft
                    </button>
                  )}
                </form>
              ) : null}
            </>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
