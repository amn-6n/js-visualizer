import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel } from "../ui/GlassPanel";
import { useVisualizationStore } from "../../store/useVisualizationStore";

export function MicrotaskQueue() {
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const step = executionSteps[currentStepIndex];
  const microtasks = step?.microtaskQueue ?? [];

  return (
    <GlassPanel title="Microtask Queue" titleColor="text-purple-glow" compact>
      <div className="flex flex-wrap gap-1.5 min-h-11 items-center">
        <AnimatePresence mode="popLayout">
          {microtasks.length === 0 ? (
            <motion.span
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.4 }}
              exit={{ opacity: 0 }}
              className="text-[10px] text-gray-600 italic w-full text-center py-1"
            >
              Empty
            </motion.span>
          ) : (
            microtasks.map((task) => (
              <motion.div
                key={task.id}
                layout
                initial={{ opacity: 0, scale: 0.5, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.5, x: -30 }}
                transition={{
                  type: "spring",
                  stiffness: 500,
                  damping: 25,
                }}
                className="rounded-md border border-purple/20 bg-purple/10 px-2 py-1 text-[11px] font-mono text-purple-glow"
              >
                {task.label}
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </GlassPanel>
  );
}
