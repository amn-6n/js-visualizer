import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel } from "../ui/GlassPanel";
import { useVisualizationStore } from "../../store/useVisualizationStore";

export function ConsoleOutput() {
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const step = executionSteps[currentStepIndex];
  const logs = step?.consoleOutput ?? [];

  return (
    <GlassPanel
      title="Console"
      titleColor="text-gray-500"
      className="flex flex-col h-full"
    >
      <div className="flex-1 overflow-y-auto min-h-0 font-mono text-[11px]">
        <AnimatePresence mode="popLayout">
          {logs.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              className="text-gray-600 italic py-2 text-center text-[10px]"
            >
              No output
            </motion.div>
          ) : (
            logs.map((log, i) => (
              <motion.div
                key={`${i}-${log}`}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.02 }}
                className="py-0.5 px-1 border-b border-white/[0.03] text-gray-300 flex items-start gap-1.5"
              >
                <span className="text-gray-600 select-none shrink-0">
                  &gt;
                </span>
                <span className="break-all">{log}</span>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </GlassPanel>
  );
}
