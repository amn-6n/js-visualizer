import { GlassPanel } from "../ui/GlassPanel";
import { useVisualizationStore } from "../../store/useVisualizationStore";

export function ExecutionContext() {
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const step = executionSteps[currentStepIndex];
  const frames = step?.callStack ?? [];

  // Show variables from the topmost frame
  const topFrame = frames[frames.length - 1];
  const vars = topFrame?.variables ?? {};
  const entries = Object.entries(vars);

  return (
    <GlassPanel title="Variables" titleColor="text-cyan-glow" compact>
      <div className="min-h-[28px] max-h-[100px] overflow-y-auto">
        {entries.length === 0 ? (
          <div className="text-[10px] text-gray-600 italic text-center py-1">
            No variables
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
            {entries.map(([key, val]) => (
              <div
                key={key}
                className="flex items-center text-[10px] font-mono overflow-hidden"
              >
                <span className="text-cyan-glow shrink-0">{key}</span>
                <span className="text-gray-600 mx-0.5">=</span>
                <span className="text-gray-400 truncate">{val}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </GlassPanel>
  );
}
