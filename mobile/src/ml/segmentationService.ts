import {
  loadTensorflowModel,
  type TfliteModel,
} from "react-native-fast-tflite";
import { MODEL_ASSETS, MODEL_CONFIG } from "./modelRegistry";
import { describeMlError, MlServiceError } from "./mlError";
import {
  createFloat32InputBuffer,
  readFloat32ModelOutput,
  validateModelSignature,
} from "./tensorUtils";

const UNET_INPUT_LENGTH =
  MODEL_CONFIG.unetInputSize * MODEL_CONFIG.unetInputSize * 3;
const UNET_MASK_LENGTH =
  MODEL_CONFIG.unetInputSize * MODEL_CONFIG.unetInputSize;

let unetModel: TfliteModel | null = null;
let unetLoadPromise: Promise<void> | null = null;

export function loadUnet(): Promise<void> {
  if (unetModel !== null) {
    return Promise.resolve();
  }
  if (unetLoadPromise !== null) {
    return unetLoadPromise;
  }

  unetLoadPromise = loadTensorflowModel(MODEL_ASSETS.unet, [])
    .then((model) => {
      validateModelSignature(
        model,
        "SkinScan U-Net",
        [1, MODEL_CONFIG.unetInputSize, MODEL_CONFIG.unetInputSize, 3],
        [1, MODEL_CONFIG.unetInputSize, MODEL_CONFIG.unetInputSize, 1],
      );
      unetModel = model;
    })
    .catch((error: unknown) => {
      unetModel = null;
      unetLoadPromise = null;
      if (error instanceof MlServiceError) {
        throw error;
      }
      throw new MlServiceError(
        "MODEL_LOAD_FAILED",
        `Could not load the lesion segmentation model: ${describeMlError(error)}`,
      );
    });

  return unetLoadPromise;
}

export function isUnetLoaded(): boolean {
  return unetModel !== null;
}

export async function segmentLesion(
  imageTensor: Float32Array,
): Promise<Float32Array> {
  const inputBuffer = createFloat32InputBuffer(
    imageTensor,
    UNET_INPUT_LENGTH,
    "U-Net input",
  );
  await loadUnet();

  if (unetModel === null) {
    throw new MlServiceError(
      "MODEL_LOAD_FAILED",
      "The lesion segmentation model is not available after loading.",
    );
  }

  let outputBuffers: ArrayBuffer[];
  try {
    outputBuffers = await unetModel.run([inputBuffer]);
  } catch (error: unknown) {
    throw new MlServiceError(
      "INFERENCE_FAILED",
      `Lesion segmentation failed: ${describeMlError(error)}`,
    );
  }

  const mask = readFloat32ModelOutput(
    outputBuffers,
    UNET_MASK_LENGTH,
    "U-Net output",
  );
  for (let index = 0; index < mask.length; index += 1) {
    if (!Number.isFinite(mask[index])) {
      throw new MlServiceError(
        "INVALID_MODEL_OUTPUT",
        `U-Net mask contains a non-finite value at index ${index}.`,
      );
    }
    mask[index] = Math.min(1, Math.max(0, mask[index]));
  }

  return mask;
}
