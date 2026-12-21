export type MlServiceErrorCode =
  | "MODEL_LOAD_FAILED"
  | "INVALID_INPUT"
  | "INVALID_MODEL"
  | "INFERENCE_FAILED"
  | "INVALID_MODEL_OUTPUT"
  | "IMAGE_PREPROCESS_FAILED";

export class MlServiceError extends Error {
  constructor(
    public readonly code: MlServiceErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MlServiceError";
  }
}

export function describeMlError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
