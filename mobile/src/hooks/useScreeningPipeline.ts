import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  PipelineError,
  runScreeningPipeline,
  type ScreeningCapturePayload,
  type ScreeningPipelineResult,
  type ScreeningPipelineStage,
} from "../ml/inferencePipeline";

export type ScreeningPipelineStatus =
  "idle" | ScreeningPipelineStage | "done" | "error";

export interface ScreeningPipelineHook {
  status: ScreeningPipelineStatus;
  progressLabel: string;
  result: ScreeningPipelineResult | null;
  error: PipelineError | null;
  runPipeline: (payload: ScreeningCapturePayload) => Promise<void>;
  resetPipeline: () => void;
}

const progressTranslationKeys: Record<
  ScreeningPipelineStatus,
  { key: string; fallback: string }
> = {
  idle: { key: "pipelineIdle", fallback: "Ready to analyze on this device" },
  loading_models: {
    key: "pipelineLoadingModels",
    fallback: "Preparing offline screening models…",
  },
  preprocess: {
    key: "pipelinePreprocess",
    fallback: "Preparing your photo…",
  },
  classifying: {
    key: "pipelineClassifying",
    fallback: "Reviewing image patterns…",
  },
  segmenting: {
    key: "pipelineSegmenting",
    fallback: "Locating the visible area…",
  },
  measuring: {
    key: "pipelineMeasuring",
    fallback: "Calculating the reference scale…",
  },
  done: { key: "pipelineDone", fallback: "Screening support is ready" },
  error: { key: "pipelineErrorGeneric", fallback: "Analysis needs attention" },
};

export function useScreeningPipeline(): ScreeningPipelineHook {
  const { t } = useTranslation();
  const [status, setStatus] = useState<ScreeningPipelineStatus>("idle");
  const [result, setResult] = useState<ScreeningPipelineResult | null>(null);
  const [error, setError] = useState<PipelineError | null>(null);
  const mounted = useRef(false);
  const running = useRef(false);
  const generation = useRef(0);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
    };
  }, []);

  const resetPipeline = useCallback((): void => {
    generation.current += 1;
    running.current = false;
    setStatus("idle");
    setResult(null);
    setError(null);
  }, []);

  const runPipeline = useCallback(
    async (payload: ScreeningCapturePayload): Promise<void> => {
      if (running.current) {
        return;
      }

      running.current = true;
      const currentGeneration = generation.current + 1;
      generation.current = currentGeneration;
      setStatus("loading_models");
      setResult(null);
      setError(null);

      const isCurrent = (): boolean =>
        mounted.current && generation.current === currentGeneration;

      try {
        const pipelineResult = await runScreeningPipeline(payload, (stage) => {
          if (isCurrent()) {
            setStatus(stage);
          }
        });
        if (isCurrent()) {
          setResult(pipelineResult);
          setStatus("done");
        }
      } catch (caught: unknown) {
        const pipelineError =
          caught instanceof PipelineError
            ? caught
            : new PipelineError(
                "MEASUREMENT_FAILED",
                caught instanceof Error
                  ? caught.message
                  : "Screening analysis could not be completed.",
                { cause: caught },
              );
        if (isCurrent()) {
          setError(pipelineError);
          setStatus("error");
        }
      } finally {
        if (generation.current === currentGeneration) {
          running.current = false;
        }
      }
    },
    [],
  );

  const progressTranslation = progressTranslationKeys[status];
  const progressLabel = t(progressTranslation.key, {
    defaultValue: progressTranslation.fallback,
  });

  return {
    status,
    progressLabel,
    result,
    error,
    runPipeline,
    resetPipeline,
  };
}
