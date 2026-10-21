export {
  ensureStartingSign,
  SignMapEditor,
  SignPinIcon,
  type DraftMap,
  type DraftSign,
  type SignDeleteCommitInput,
  type SignDeleteCommitResult,
  type SignDetailsCommitInput,
  type SignDetailsCommitResult,
  type SignPlacementCommitInput,
  type SignPlacementCommitResult,
} from "./new/sign-map-editor";

export type SignAppearance = Pick<
  import("./new/sign-map-editor").DraftSign,
  "id" | "name" | "color" | "shape" | "border" | "pinLabel"
>;
