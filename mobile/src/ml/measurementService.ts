import type { ReferenceObject } from "./modelRegistry";
import { MlServiceError } from "./mlError";

export type ReferenceObjectOption = ReferenceObject;

export interface MeasurementOutput {
  lengthMM: number;
  areaMM2: number;
  lesionPixelCount: number;
  mmPerPixel: number;
  boundingBox: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  } | null;
}

function validateMask(
  mask: Float32Array,
  maskSize: number,
  threshold: number,
): void {
  if (
    !Number.isInteger(maskSize) ||
    maskSize <= 0 ||
    !Number.isSafeInteger(maskSize * maskSize) ||
    mask.length !== maskSize * maskSize
  ) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Mask size must be a positive integer matching the mask data length.",
    );
  }
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Mask threshold must be a finite value within [0, 1].",
    );
  }
}

export function scaleReferenceToMask(
  referencePixelDiameterOriginal: number,
  originalImageWidth: number,
  maskSize: number,
): number {
  if (
    !Number.isFinite(referencePixelDiameterOriginal) ||
    referencePixelDiameterOriginal < 0 ||
    !Number.isFinite(originalImageWidth) ||
    originalImageWidth <= 0 ||
    !Number.isInteger(maskSize) ||
    maskSize <= 0 ||
    !Number.isSafeInteger(maskSize * maskSize)
  ) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Reference pixel diameter, image width, and mask size must be valid positive measurements.",
    );
  }
  if (referencePixelDiameterOriginal === 0) {
    return 0;
  }

  const scaledReference =
    (referencePixelDiameterOriginal * maskSize) / originalImageWidth;
  if (!Number.isFinite(scaledReference)) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Reference diameter could not be scaled to mask coordinates.",
    );
  }
  return scaledReference;
}

export function measureLesionFromMask(
  mask: Float32Array,
  maskSize: number,
  referencePixelInMask: number,
  referenceDiameterMM: number,
  threshold = 0.5,
): MeasurementOutput {
  validateMask(mask, maskSize, threshold);
  if (
    !Number.isFinite(referencePixelInMask) ||
    referencePixelInMask < 0 ||
    !Number.isFinite(referenceDiameterMM) ||
    referenceDiameterMM <= 0
  ) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Reference pixel diameter must be non-negative and reference diameter must be positive.",
    );
  }

  const mmPerPixel =
    referencePixelInMask === 0 ? 0 : referenceDiameterMM / referencePixelInMask;
  if (!Number.isFinite(mmPerPixel)) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Reference measurements produce an invalid millimeter-per-pixel scale.",
    );
  }
  let lesionPixelCount = 0;
  let minX = maskSize;
  let minY = maskSize;
  let maxX = -1;
  let maxY = -1;

  for (let index = 0; index < mask.length; index += 1) {
    const value = mask[index];
    if (!Number.isFinite(value) || value <= threshold) {
      continue;
    }

    const x = index % maskSize;
    const y = Math.floor(index / maskSize);
    lesionPixelCount += 1;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (lesionPixelCount === 0) {
    return {
      lengthMM: 0,
      areaMM2: 0,
      lesionPixelCount: 0,
      mmPerPixel,
      boundingBox: null,
    };
  }

  const boundingBox = { minX, minY, maxX, maxY };
  const boundingBoxWidth = maxX - minX + 1;
  const boundingBoxHeight = maxY - minY + 1;
  const lengthMM = Math.max(boundingBoxWidth, boundingBoxHeight) * mmPerPixel;
  const areaMM2 = lesionPixelCount * mmPerPixel * mmPerPixel;
  if (!Number.isFinite(lengthMM) || !Number.isFinite(areaMM2)) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Reference measurements produce an invalid lesion size.",
    );
  }

  return {
    lengthMM,
    areaMM2,
    lesionPixelCount,
    mmPerPixel,
    boundingBox,
  };
}

export function maskToRgbaOverlay(
  mask: Float32Array,
  maskSize: number,
  threshold = 0.5,
): Uint8Array {
  validateMask(mask, maskSize, threshold);

  const rgba = new Uint8Array(mask.length * 4);
  for (let index = 0; index < mask.length; index += 1) {
    if (Number.isFinite(mask[index]) && mask[index] > threshold) {
      const offset = index * 4;
      rgba[offset] = 255;
      rgba[offset + 1] = 78;
      rgba[offset + 2] = 64;
      rgba[offset + 3] = 112;
    }
  }

  return rgba;
}
