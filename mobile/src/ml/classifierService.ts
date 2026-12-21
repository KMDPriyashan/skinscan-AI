import {
  loadTensorflowModel,
  type TfliteModel,
} from "react-native-fast-tflite";
import {
  CLASS_NAMES,
  MODEL_ASSETS,
  MODEL_CONFIG,
  TEMPERATURE,
} from "./modelRegistry";
import { describeMlError, MlServiceError } from "./mlError";
import {
  createFloat32InputBuffer,
  readFloat32ModelOutput,
  validateModelSignature,
} from "./tensorUtils";

export interface ClassificationOutput {
  className: string;
  classIndex: number;
  rawConfidence: number;
  calibratedConfidence: number;
  calibratedProbabilities: number[];
}

const CLASSIFIER_INPUT_LENGTH =
  MODEL_CONFIG.classifierInputSize * MODEL_CONFIG.classifierInputSize * 3;

let classifierModel: TfliteModel | null = null;
let classifierLoadPromise: Promise<void> | null = null;

export function loadClassifier(): Promise<void> {
  if (classifierModel !== null) {
    return Promise.resolve();
  }
  if (classifierLoadPromise !== null) {
    return classifierLoadPromise;
  }

  classifierLoadPromise = loadTensorflowModel(MODEL_ASSETS.classifier, [])
    .then((model) => {
      validateModelSignature(
        model,
        "SkinScan classifier",
        [
          1,
          MODEL_CONFIG.classifierInputSize,
          MODEL_CONFIG.classifierInputSize,
          3,
        ],
        [1, MODEL_CONFIG.numClasses],
      );
      classifierModel = model;
    })
    .catch((error: unknown) => {
      classifierModel = null;
      classifierLoadPromise = null;
      if (error instanceof MlServiceError) {
        throw error;
      }
      throw new MlServiceError(
        "MODEL_LOAD_FAILED",
        `Could not load the skin classifier: ${describeMlError(error)}`,
      );
    });

  return classifierLoadPromise;
}

export function isClassifierLoaded(): boolean {
  return classifierModel !== null;
}

export function applyTemperatureScaling(
  rawProbs: Float32Array | number[],
  temperature: number,
): number[] {
  if (
    rawProbs.length === 0 ||
    !Number.isFinite(temperature) ||
    temperature <= 0
  ) {
    throw new MlServiceError(
      "INVALID_INPUT",
      "Temperature scaling requires probabilities and a finite positive temperature.",
    );
  }

  let maxLogProbability = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < rawProbs.length; index += 1) {
    const probability = rawProbs[index];
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      throw new MlServiceError(
        "INVALID_MODEL_OUTPUT",
        `Classifier probability at index ${index} is outside [0, 1].`,
      );
    }
    if (probability > 0) {
      maxLogProbability = Math.max(maxLogProbability, Math.log(probability));
    }
  }

  if (!Number.isFinite(maxLogProbability)) {
    throw new MlServiceError(
      "INVALID_MODEL_OUTPUT",
      "Classifier probabilities must contain at least one value greater than zero.",
    );
  }

  const scaledProbabilities = new Array<number>(rawProbs.length);
  let probabilitySum = 0;
  for (let index = 0; index < rawProbs.length; index += 1) {
    const probability = rawProbs[index];
    const scaled =
      probability === 0
        ? 0
        : Math.exp((Math.log(probability) - maxLogProbability) / temperature);
    scaledProbabilities[index] = scaled;
    probabilitySum += scaled;
  }

  if (!Number.isFinite(probabilitySum) || probabilitySum <= 0) {
    throw new MlServiceError(
      "INVALID_MODEL_OUTPUT",
      "Classifier probabilities could not be normalized.",
    );
  }

  for (let index = 0; index < scaledProbabilities.length; index += 1) {
    scaledProbabilities[index] /= probabilitySum;
  }

  return scaledProbabilities;
}

export async function classifySkin(
  imageTensor: Float32Array,
): Promise<ClassificationOutput> {
  const inputBuffer = createFloat32InputBuffer(
    imageTensor,
    CLASSIFIER_INPUT_LENGTH,
    "Classifier input",
  );
  await loadClassifier();

  if (classifierModel === null) {
    throw new MlServiceError(
      "MODEL_LOAD_FAILED",
      "The skin classifier is not available after loading.",
    );
  }

  let outputBuffers: ArrayBuffer[];
  try {
    outputBuffers = await classifierModel.run([inputBuffer]);
  } catch (error: unknown) {
    throw new MlServiceError(
      "INFERENCE_FAILED",
      `Skin classification failed: ${describeMlError(error)}`,
    );
  }

  const rawProbabilities = readFloat32ModelOutput(
    outputBuffers,
    MODEL_CONFIG.numClasses,
    "Classifier output",
  );
  const calibratedProbabilities = applyTemperatureScaling(
    rawProbabilities,
    TEMPERATURE,
  );

  let classIndex = 0;
  for (let index = 1; index < calibratedProbabilities.length; index += 1) {
    if (calibratedProbabilities[index] > calibratedProbabilities[classIndex]) {
      classIndex = index;
    }
  }

  const className = CLASS_NAMES[classIndex];
  if (className === undefined) {
    throw new MlServiceError(
      "INVALID_MODEL_OUTPUT",
      `Classifier returned an unsupported class index: ${classIndex}.`,
    );
  }

  return {
    className,
    classIndex,
    rawConfidence: rawProbabilities[classIndex],
    calibratedConfidence: calibratedProbabilities[classIndex],
    calibratedProbabilities,
  };
}
