import type { ClassificationOutput } from "./classifierService";
import { classifySkin, loadClassifier } from "./classifierService";
import {
  measureLesionFromMask,
  maskToRgbaOverlay,
  scaleReferenceToMask,
  type MeasurementOutput,
} from "./measurementService";
import { prepareImageTensor } from "./imagePreprocess";
import { describeMlError, MlServiceError } from "./mlError";
import { MODEL_CONFIG } from "./modelRegistry";
import { loadUnet, segmentLesion } from "./segmentationService";

export interface ScreeningCapturePayload {
  imageUri: string;
  originalWidth: number;
  originalHeight: number;
  referencePixelDiameterOriginal: number;
  referenceDiameterMM: number;
  referenceObjectLabel: string;
}

export type ScreeningPipelineStage =
  "loading_models" | "preprocess" | "classifying" | "segmenting" | "measuring";

export interface ScreeningPipelineTiming {
  preprocessMs: number;
  classifyMs: number;
  segmentMs: number;
  measureMs: number;
  totalMs: number;
}

export interface ScreeningPipelineResult {
  classification: ClassificationOutput;
  segmentation: {
    mask: Float32Array;
    maskSize: number;
    overlayRgba: Uint8Array | null;
  };
  measurement: MeasurementOutput;
  timing: ScreeningPipelineTiming;
  warnings: string[];
}

export type PipelineErrorCode =
  | "MODEL_LOAD_FAILED"
  | "PREPROCESS_FAILED"
  | "CLASSIFY_FAILED"
  | "SEGMENT_FAILED"
  | "MEASUREMENT_FAILED"
  | "INVALID_REFERENCE"
  | "PIPELINE_BUSY";

export class PipelineError extends Error {
  constructor(
    public readonly code: PipelineErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "PipelineError";
  }
}

type PipelineProgressCallback = (stage: ScreeningPipelineStage) => void;

const CONFIDENCE_WARNING_THRESHOLD = 0.6;
const SMALL_LESION_PIXEL_THRESHOLD = 5;

let pipelineInFlight = false;

function elapsedMs(startedAt: number): number {
  return Math.max(0, performance.now() - startedAt);
}

function wrapError(
  code: PipelineErrorCode,
  message: string,
  error: unknown,
): PipelineError {
  if (error instanceof PipelineError) {
    return error;
  }
  return new PipelineError(code, `${message}: ${describeMlError(error)}`, {
    cause: error,
  });
}

function validatePayload(payload: ScreeningCapturePayload): void {
  if (
    payload.imageUri.trim().length === 0 ||
    !Number.isSafeInteger(payload.originalWidth) ||
    !Number.isSafeInteger(payload.originalHeight) ||
    payload.originalWidth <= 0 ||
    payload.originalHeight <= 0
  ) {
    throw new PipelineError(
      "PREPROCESS_FAILED",
      "The captured image is missing or has invalid dimensions. Capture it again.",
    );
  }

  if (
    !Number.isFinite(payload.referencePixelDiameterOriginal) ||
    payload.referencePixelDiameterOriginal < 20 ||
    payload.referencePixelDiameterOriginal >
      Math.min(payload.originalWidth, payload.originalHeight) * 0.4 ||
    !Number.isFinite(payload.referenceDiameterMM) ||
    payload.referenceDiameterMM <= 0 ||
    payload.referenceObjectLabel.trim().length === 0
  ) {
    throw new PipelineError(
      "INVALID_REFERENCE",
      "A valid, visible reference object and its known size are required. Retake the photo with the reference in frame.",
    );
  }
}

export async function runScreeningPipeline(
  payload: ScreeningCapturePayload,
  onProgress?: PipelineProgressCallback,
  options: { includeOverlay?: boolean } = {},
): Promise<ScreeningPipelineResult> {
  if (pipelineInFlight) {
    throw new PipelineError(
      "PIPELINE_BUSY",
      "A screening analysis is already running. Please wait for it to finish.",
    );
  }
  pipelineInFlight = true;

  try {
    validatePayload(payload);
    onProgress?.("loading_models");
    try {
      await Promise.all([loadClassifier(), loadUnet()]);
    } catch (error: unknown) {
      throw wrapError(
        "MODEL_LOAD_FAILED",
        "Screening models could not be loaded on this device",
        error,
      );
    }

    const totalStartedAt = performance.now();
    const timing: ScreeningPipelineTiming = {
      preprocessMs: 0,
      classifyMs: 0,
      segmentMs: 0,
      measureMs: 0,
      totalMs: 0,
    };

    let classifierTensor: Float32Array | null = null;
    let segmentationTensor: Float32Array | null = null;
    let mask: Float32Array | null = null;

    try {
      onProgress?.("preprocess");
      const classifierPreprocessStartedAt = performance.now();
      try {
        const prepared = await prepareImageTensor(
          payload.imageUri,
          MODEL_CONFIG.classifierInputSize,
        );
        classifierTensor = prepared.tensor;
        if (
          prepared.originalWidth !== payload.originalWidth ||
          prepared.originalHeight !== payload.originalHeight
        ) {
          throw new PipelineError(
            "PREPROCESS_FAILED",
            "The captured image dimensions changed. Please retake the photo.",
          );
        }
      } catch (error: unknown) {
        throw wrapError(
          "PREPROCESS_FAILED",
          "The captured image could not be prepared",
          error,
        );
      }
      timing.preprocessMs += elapsedMs(classifierPreprocessStartedAt);

      onProgress?.("classifying");
      const classifyStartedAt = performance.now();
      let classification: ClassificationOutput;
      try {
        classification = await classifySkin(classifierTensor);
      } catch (error: unknown) {
        throw wrapError(
          "CLASSIFY_FAILED",
          "On-device classification failed",
          error,
        );
      } finally {
        classifierTensor.fill(0);
        classifierTensor = null;
      }
      timing.classifyMs = elapsedMs(classifyStartedAt);

      onProgress?.("preprocess");
      const segmentationPreprocessStartedAt = performance.now();
      try {
        const prepared = await prepareImageTensor(
          payload.imageUri,
          MODEL_CONFIG.unetInputSize,
        );
        segmentationTensor = prepared.tensor;
        if (
          prepared.originalWidth !== payload.originalWidth ||
          prepared.originalHeight !== payload.originalHeight
        ) {
          throw new PipelineError(
            "PREPROCESS_FAILED",
            "The captured image dimensions changed. Please retake the photo.",
          );
        }
      } catch (error: unknown) {
        throw wrapError(
          "PREPROCESS_FAILED",
          "The captured image could not be prepared for segmentation",
          error,
        );
      }
      timing.preprocessMs += elapsedMs(segmentationPreprocessStartedAt);

      onProgress?.("segmenting");
      const segmentStartedAt = performance.now();
      try {
        mask = await segmentLesion(segmentationTensor);
      } catch (error: unknown) {
        throw wrapError(
          "SEGMENT_FAILED",
          "The lesion region could not be segmented",
          error,
        );
      } finally {
        segmentationTensor.fill(0);
        segmentationTensor = null;
      }
      timing.segmentMs = elapsedMs(segmentStartedAt);

      onProgress?.("measuring");
      const measureStartedAt = performance.now();
      let measurement: MeasurementOutput;
      let overlayRgba: Uint8Array | null = null;
      try {
        const sourceSquareSide = Math.min(
          payload.originalWidth,
          payload.originalHeight,
        );
        const referencePixelInMask = scaleReferenceToMask(
          payload.referencePixelDiameterOriginal,
          sourceSquareSide,
          MODEL_CONFIG.unetInputSize,
        );
        if (referencePixelInMask <= 0) {
          throw new PipelineError(
            "INVALID_REFERENCE",
            "The reference object is too small to measure. Retake with the reference closer to the camera.",
          );
        }
        measurement = measureLesionFromMask(
          mask,
          MODEL_CONFIG.unetInputSize,
          referencePixelInMask,
          payload.referenceDiameterMM,
        );
        if (options.includeOverlay === true) {
          overlayRgba = maskToRgbaOverlay(mask, MODEL_CONFIG.unetInputSize);
        }
      } catch (error: unknown) {
        if (
          error instanceof PipelineError &&
          error.code === "INVALID_REFERENCE"
        ) {
          throw error;
        }
        throw wrapError(
          "MEASUREMENT_FAILED",
          "The lesion size could not be measured",
          error,
        );
      }
      timing.measureMs = elapsedMs(measureStartedAt);
      timing.totalMs = elapsedMs(totalStartedAt);

      const warnings: string[] = [];
      if (classification.calibratedConfidence < CONFIDENCE_WARNING_THRESHOLD) {
        warnings.push("LOW_CLASSIFICATION_CONFIDENCE");
      }
      if (
        measurement.lesionPixelCount > 0 &&
        measurement.lesionPixelCount < SMALL_LESION_PIXEL_THRESHOLD
      ) {
        warnings.push("SMALL_SEGMENTED_AREA");
      }
      if (measurement.lesionPixelCount === 0) {
        warnings.push("NO_LESION_PIXELS");
      }

      return {
        classification,
        segmentation: {
          mask,
          maskSize: MODEL_CONFIG.unetInputSize,
          overlayRgba,
        },
        measurement,
        timing,
        warnings,
      };
    } finally {
      classifierTensor?.fill(0);
      segmentationTensor?.fill(0);
    }
  } catch (error: unknown) {
    if (error instanceof PipelineError) {
      throw error;
    }
    if (error instanceof MlServiceError) {
      throw wrapError(
        "MEASUREMENT_FAILED",
        "Screening analysis could not be completed",
        error,
      );
    }
    throw wrapError(
      "MEASUREMENT_FAILED",
      "Screening analysis could not be completed",
      error,
    );
  } finally {
    pipelineInFlight = false;
  }
}
