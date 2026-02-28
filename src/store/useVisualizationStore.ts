import { create } from "zustand";
import { executeCode } from "../engine";
import type { ExecutionStep } from "../engine";

interface VisualizationStore {
  code: string;
  executionSteps: ExecutionStep[];
  currentStepIndex: number;
  isPlaying: boolean;
  playbackSpeed: number;
  isExecuting: boolean;
  error: string | null;

  setCode: (code: string) => void;
  runCode: () => void;
  resetExecution: () => void;
  nextStep: () => void;
  prevStep: () => void;
  goToStep: (index: number) => void;
  play: () => void;
  pause: () => void;
  setPlaybackSpeed: (speed: number) => void;
  getCurrentStep: () => ExecutionStep | null;
}

export const useVisualizationStore = create<VisualizationStore>(
  (set, get) => ({
    code: `console.log("Start");

setTimeout(function timeout() {
  console.log("setTimeout");
}, 0);

Promise.resolve("Resolved!")
  .then(function onFulfilled(value) {
    console.log("Promise:", value);
  });

console.log("End");`,
    executionSteps: [],
    currentStepIndex: 0,
    isPlaying: false,
    playbackSpeed: 1,
    isExecuting: false,
    error: null,

    setCode: (code) => set({ code }),

    runCode: () => {
      const { code } = get();
      set({ isExecuting: true, error: null, isPlaying: false });

      try {
        const steps = executeCode(code);
        set({
          executionSteps: steps,
          currentStepIndex: 0,
          isExecuting: false,
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        set({
          error: msg,
          isExecuting: false,
          executionSteps: [],
          currentStepIndex: 0,
        });
      }
    },

    resetExecution: () =>
      set({
        executionSteps: [],
        currentStepIndex: 0,
        isPlaying: false,
        error: null,
      }),

    nextStep: () => {
      const { currentStepIndex, executionSteps } = get();
      if (currentStepIndex < executionSteps.length - 1) {
        set({ currentStepIndex: currentStepIndex + 1 });
      } else {
        set({ isPlaying: false });
      }
    },

    prevStep: () => {
      const { currentStepIndex } = get();
      if (currentStepIndex > 0) {
        set({ currentStepIndex: currentStepIndex - 1 });
      }
    },

    goToStep: (index) => {
      const { executionSteps } = get();
      if (index >= 0 && index < executionSteps.length) {
        set({ currentStepIndex: index });
      }
    },

    play: () => set({ isPlaying: true }),
    pause: () => set({ isPlaying: false }),
    setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),

    getCurrentStep: () => {
      const { executionSteps, currentStepIndex } = get();
      return executionSteps[currentStepIndex] ?? null;
    },
  })
);
