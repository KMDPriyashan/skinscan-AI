import type { TfliteModel } from "react-native-fast-tflite";
import { MlServiceError } from "./mlError";

export function createFloat32InputBuffer(
  values: Float32Array,
  expectedLength: number,
  inputName: string,
): ArrayBuffer {
  if (values.length !== expectedLength) {
    throw new MlServiceError(
      "INVALID_INPUT",
      `${inputName} must contain ${expectedLength} Float32 values; received ${values.length}.`,
    );
  }

  for (let index = 0; index < values.length; index += 1) {
    if (!Number.isFinite(values[index])) {
      throw new MlServiceError(
        "INVALID_INPUT",
        `${inputName} contains a non-finite value at index ${index}.`,
      );
    }
  }

  const buffer = new ArrayBuffer(values.byteLength);
  new Float32Array(buffer).set(values);
  return buffer;
}

export function readFloat32ModelOutput(
  outputs: ArrayBuffer[],
  expectedLength: number,
  outputName: string,
): Float32Array {
  const output = outputs[0];
  if (
    outputs.length !== 1 ||
    output === undefined ||
    output.byteLength !== expectedLength * Float32Array.BYTES_PER_ELEMENT
  ) {
    throw new MlServiceError(
      "INVALID_MODEL_OUTPUT",
      `${outputName} must contain exactly ${expectedLength} Float32 values.`,
    );
  }

  return new Float32Array(output);
}

export function validateModelSignature(
  model: TfliteModel,
  modelName: string,
  inputShape: readonly number[],
  outputShape: readonly number[],
): void {
  const input = model.inputs[0];
  const output = model.outputs[0];
  const shapeMatches = (
    actual: readonly number[] | undefined,
    expected: readonly number[],
  ): boolean =>
    actual !== undefined &&
    actual.length === expected.length &&
    actual.every((dimension, index) => dimension === expected[index]);

  if (
    model.inputs.length !== 1 ||
    model.outputs.length !== 1 ||
    input?.dataType !== "float32" ||
    output?.dataType !== "float32" ||
    !shapeMatches(input?.shape, inputShape) ||
    !shapeMatches(output?.shape, outputShape)
  ) {
    throw new MlServiceError(
      "INVALID_MODEL",
      `${modelName} has an unexpected input or output tensor signature.`,
    );
  }
}
