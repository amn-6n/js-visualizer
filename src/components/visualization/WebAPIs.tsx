import { motion, AnimatePresence } from "framer-motion";
import { GlassPanel } from "../ui/GlassPanel";
import { useVisualizationStore } from "../../store/useVisualizationStore";

export function WebAPIs() {
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const step = executionSteps[currentStepIndex];
  const apis = step?.webAPIs ?? [];

  return (
    <GlassPanel
      title="Web APIs"
      titleColor="text-amber-glow"
      className="flex flex-col h-full"
      compact
    >
      <div className="overflow-y-hidden overflow-x-hidden space-y-1.5 min-h-0 flex-1">
        <AnimatePresence mode="popLayout">
          {apis.length === 0 ? (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="text-[11px] text-gray-600 italic py-4 text-center"
            >
              No pending APIs
            </motion.div>
          ) : (
            apis.map((api) => (
              <motion.div
                key={api.id}
                layout
                initial={{ opacity: 0, x: 20, scale: 0.95 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -20, scale: 0.9 }}
                transition={{
                  type: "spring",
                  stiffness: 400,
                  damping: 25,
                }}
                className="rounded-lg border border-amber/20 bg-amber/5 px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-amber animate-pulse" />
                  <span className="text-xs font-mono text-amber-glow">
                    {api.label}
                  </span>
                </div>
                {api.delay !== undefined && (
                  <div className="mt-1 h-1 bg-white/5 rounded-full overflow-hidden">
                    <motion.div
                      className="h-full bg-linear-to-r from-amber to-amber-glow rounded-full"
                      initial={{ width: "0%" }}
                      animate={{ width: "100%" }}
                      transition={{ duration: 1.5, ease: "easeInOut" }}
                    />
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
