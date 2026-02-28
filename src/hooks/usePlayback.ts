import { useEffect, useRef, useCallback } from "react";
import { useVisualizationStore } from "../store/useVisualizationStore";

export function usePlayback() {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPlaying = useVisualizationStore((s) => s.isPlaying);
  const playbackSpeed = useVisualizationStore((s) => s.playbackSpeed);
  const nextStep = useVisualizationStore((s) => s.nextStep);
  const pause = useVisualizationStore((s) => s.pause);
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);

  const clearTimer = useCallback(() => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isPlaying && executionSteps.length > 0) {
      clearTimer();
      const ms = Math.max(200, 800 / playbackSpeed);
      intervalRef.current = setInterval(() => {
        nextStep();
      }, ms);
    } else {
      clearTimer();
    }
    return clearTimer;
  }, [isPlaying, playbackSpeed, clearTimer, nextStep, executionSteps.length]);

  // Auto-pause at end
  useEffect(() => {
    if (
      isPlaying &&
      executionSteps.length > 0 &&
      currentStepIndex >= executionSteps.length - 1
    ) {
      pause();
    }
  }, [currentStepIndex, executionSteps.length, isPlaying, pause]);

  return { isPlaying };
}
