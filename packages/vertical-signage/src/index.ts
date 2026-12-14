export {
  createSignageSignalMapperRegistry,
  mapSignageSourceRecord,
} from "./signal-mapping";
export { signageDefaultPmChecklist } from "./default-pm-checklist";
export { qualifySignageLead } from "./opportunity-qualification";
export type {
  SignageLeadQualification,
  SignageLeadQualificationReason,
  SignageLeadRole,
} from "./opportunity-qualification";
export {
  signageProjectRegistration,
  validateSignageProjectPayload,
} from "./project-adapter";
export {
  acceptConcept,
  advanceRenderJob,
  calibrateMeasurement,
  createConceptVersion,
  refineConceptVersion,
} from "./mockup-domain";
export type {
  ConceptDecision,
  MeasurementVersion,
  MockupAccuracy,
  PlacementVersion,
  PricingReadiness,
  RenderJob,
  RenderStatus,
  SignConceptVersion,
  SignSpecVersion,
} from "./mockup-domain";
export {
  buildMockupPrompt,
  MOCKUP_ARTWORK_IDENTITY_LOCK,
} from "./mockup-prompt";
export {
  mockupTextLineSpec,
  validateMockupTextComposition,
  validateMockupTextLineInput,
} from "./mockup-text-composition";
export type {
  MockupTextLineInput,
  FrozenMockupTextLine,
  FrozenMockupArtworkElement,
  MockupTextComposition,
} from "./mockup-text-composition";
export type {
  BuiltMockupPrompt,
  MockupColor,
  MockupPromptPlacement,
  MockupPromptSpec,
  MockupRenderMode,
  MockupSignType,
} from "./mockup-prompt";
export type {
  NormalizedSignageProjectRows,
  SignageProjectIssueCode,
  SignageProjectPayload,
  SignageProjectValidationIssue,
  SignageProjectValidationResult,
} from "./project-adapter";
