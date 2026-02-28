import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel } from "../ui/GlassPanel";
import { useVisualizationStore } from "../../store/useVisualizationStore";

export function CallStack() {
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const step = executionSteps[currentStepIndex];
  const frames = step?.callStack ?? [];

  return (
    <GlassPanel
      title="Call Stack"
      titleColor="text-accent-glow"
      className="flex flex-col h-full"
    >
      <div className="flex-1 overflow-y-auto space-y-1.5 min-h-0">
        <AnimatePresence mode="popLayout">
          {frames.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-[11px] text-gray-600 italic py-4 text-center"
            >
              Empty
            </motion.div>
          ) : (
            [...frames].reverse().map((frame, i) => (
              <motion.div
                key={frame.id}
                layout
                initial={{ opacity: 0, y: -20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -20, scale: 0.95 }}
                transition={{
                  type: "spring",
                  stiffness: 500,
                  damping: 30,
                  mass: 0.8,
                }}
                className={`rounded-lg border px-2.5 py-1.5 ${
                  i === 0
                    ? "bg-accent/10 border-accent/30 shadow-sm shadow-accent/10"
                    : "bg-white/[0.02] border-white/5"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono font-semibold ${
                      i === 0 ? "text-accent-glow" : "text-gray-400"
                    }`}
                  >
                    {frame.name}()
                  </span>
                  {frame.line && (
                    <span className="text-[10px] text-gray-600">
                      :{frame.line}
                    </span>
                  )}
                </div>
                {Object.keys(frame.variables).length > 0 && (
                  <div className="mt-1 space-y-0.5">
                    {Object.entries(frame.variables)
                      .slice(0, 4)
                      .map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center text-[10px] font-mono"
                        >
                          <span className="text-purple-glow mr-1">{k}:</span>
                          <span className="text-gray-500 truncate">{v}</span>
                        </div>
                      ))}
                  </div>
                )}
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </GlassPanel>
  );
}
