import { useState } from "react";
import { useVisualizationStore } from "../../store/useVisualizationStore";
import { codeExamples } from "../../utils/codeExamples";
import { AnimatedButton } from "../ui/AnimatedButton";

export function EditorControls() {
  const runCode = useVisualizationStore((s) => s.runCode);
  const resetExecution = useVisualizationStore((s) => s.resetExecution);
  const setCode = useVisualizationStore((s) => s.setCode);
  const isExecuting = useVisualizationStore((s) => s.isExecuting);
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const [showExamples, setShowExamples] = useState(false);

  return (
    <div className="flex items-center gap-2 p-2 border-b border-white/5">
      <AnimatedButton
        onClick={runCode}
        disabled={isExecuting}
        variant="primary"
        size="sm"
      >
        <svg
          className="w-3.5 h-3.5"
          viewBox="0 0 24 24"
          fill="currentColor"
        >
          <path d="M8 5v14l11-7z" />
        </svg>
        Run
      </AnimatedButton>

      {executionSteps.length > 0 && (
        <AnimatedButton onClick={resetExecution} variant="ghost" size="sm">
          <svg
            className="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
          </svg>
          Reset
        </AnimatedButton>
      )}

      <div className="relative ml-auto">
        <AnimatedButton
          onClick={() => setShowExamples(!showExamples)}
          variant="ghost"
          size="sm"
        >
          <svg
            className="w-3.5 h-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
            <polyline points="14,2 14,8 20,8" />
          </svg>
          Examples
        </AnimatedButton>

        {showExamples && (
          <div className="absolute right-0 top-full mt-1 w-64 bg-surface border border-white/10 rounded-lg shadow-2xl z-50 overflow-hidden">
            {codeExamples.map((example) => (
              <button
                key={example.name}
                onClick={() => {
                  setCode(example.code);
                  resetExecution();
                  setShowExamples(false);
                }}
                className="w-full text-left px-3 py-2 hover:bg-white/5 transition-colors border-b border-white/5 last:border-0 cursor-pointer"
              >
                <div className="text-xs font-medium text-gray-200">
                  {example.name}
                </div>
                <div className="text-[10px] text-gray-500">
                  {example.description}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
