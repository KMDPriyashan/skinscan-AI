import { Buffer } from "buffer";
import * as jpeg from "jpeg-js";
import { Image, type ImageSize } from "react-native";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { describeMlError, MlServiceError } from "./mlError";

export type ImageTensorSize = 224 | 256;

function getImageDimensions(imageUri: string): Promise<ImageSize> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      imageUri,
      (width, height) => resolve({ width, height }),
      (error: unknown) => reject(error),
    );
  });
}

function decodeRgbTensor(
  jpegBase64: string,
  targetSize: ImageTensorSize,
): Float32Array {
  const decoded = jpeg.decode(Buffer.from(jpegBase64, "base64"), {
    useTArray: true,
    formatAsRGBA: true,
  });
  const expectedPixelCount = targetSize * targetSize;
  if (
    decoded.width !== targetSize ||
    decoded.height !== targetSize ||
    decoded.data.length !== expectedPixelCount * 4
  ) {
    throw new MlServiceError(
      "IMAGE_PREPROCESS_FAILED",
      "The resized JPEG did not decode to the requested image dimensions.",
    );
  }

  const tensor = new Float32Array(expectedPixelCount * 3);
  let tensorIndex = 0;
  for (let pixelIndex = 0; pixelIndex < decoded.data.length; pixelIndex += 4) {
    tensor[tensorIndex] = decoded.data[pixelIndex] / 255;
    tensor[tensorIndex + 1] = decoded.data[pixelIndex + 1] / 255;
    tensor[tensorIndex + 2] = decoded.data[pixelIndex + 2] / 255;
    tensorIndex += 3;
  }

  return tensor;
}

export async function prepareImageTensor(
  imageUri: string,
  targetSize: ImageTensorSize,
): Promise<{
  tensor: Float32Array;
  originalWidth: number;
  originalHeight: number;
}> {
  if (
    imageUri.trim().length === 0 ||
    (targetSize !== 224 && targetSize !== 256)
  ) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "A valid image URI and target size of 224 or 256 are required.",
    );
  }

  let temporaryFile: File | null = null;
  try {
    const { width: originalWidth, height: originalHeight } =
      await getImageDimensions(imageUri);
    if (
      !Number.isFinite(originalWidth) ||
      !Number.isFinite(originalHeight) ||
      originalWidth <= 0 ||
      originalHeight <= 0
    ) {
      throw new MlServiceError(
        "IMAGE_PREPROCESS_FAILED",
        "The source image has invalid dimensions.",
      );
    }

    const cropSide = Math.min(originalWidth, originalHeight);
    const cropOriginX = Math.floor((originalWidth - cropSide) / 2);
    const cropOriginY = Math.floor((originalHeight - cropSide) / 2);
    const imageRef = await ImageManipulator.manipulate(imageUri)
      .crop({
        originX: cropOriginX,
        originY: cropOriginY,
        width: cropSide,
        height: cropSide,
      })
      .resize({ width: targetSize, height: targetSize })
      .renderAsync();
    const savedImage = await imageRef.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.92,
    });

    temporaryFile = new File(savedImage.uri);
    const jpegBase64 = await temporaryFile.base64();
    const tensor = decodeRgbTensor(jpegBase64, targetSize);

    return { tensor, originalWidth, originalHeight };
  } catch (error: unknown) {
    if (error instanceof MlServiceError) {
      throw error;
    }
    throw new MlServiceError(
      "IMAGE_PREPROCESS_FAILED",
      `Could not prepare the screening image: ${describeMlError(error)}`,
    );
  } finally {
    if (temporaryFile?.exists) {
      try {
        temporaryFile.delete();
      } catch (error: unknown) {
        console.warn("Could not remove the temporary resized image:", error);
      }
    }
  }
}
