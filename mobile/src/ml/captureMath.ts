export interface ScreeningCapturePayload {
  imageUri: string;
  originalWidth: number;
  originalHeight: number;
  referencePixelDiameterOriginal: number;
  referenceDiameterMM: number;
  referenceObjectLabel: string;
}

/**
 * Converts a circle measured in preview layout units to source-image pixels.
 * The cover scale accounts for the preview crop; layout units and source pixels
 * share the same scale ratio regardless of the device pixel density.
 */
export function mapOverlayCircleToImagePixels(
  overlayDiameterDp: number,
  previewWidthDp: number,
  previewHeightDp: number,
  imageWidthPx: number,
  imageHeightPx: number,
): number {
  if (
    !Number.isFinite(overlayDiameterDp) ||
    !Number.isFinite(previewWidthDp) ||
    !Number.isFinite(previewHeightDp) ||
    !Number.isFinite(imageWidthPx) ||
    !Number.isFinite(imageHeightPx) ||
    overlayDiameterDp <= 0 ||
    previewWidthDp <= 0 ||
    previewHeightDp <= 0 ||
    imageWidthPx <= 0 ||
    imageHeightPx <= 0
  ) {
    return 0;
  }

  const coverScale = Math.max(
    previewWidthDp / imageWidthPx,
    previewHeightDp / imageHeightPx,
  );
  const imageDiameter = overlayDiameterDp / coverScale;

  if (!Number.isFinite(imageDiameter)) {
    return 0;
  }

  return Math.min(imageDiameter, imageWidthPx, imageHeightPx);
}
