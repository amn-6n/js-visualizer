import { CallStack } from "../visualization/CallStack";
import { WebAPIs } from "../visualization/WebAPIs";
import { EventLoop } from "../visualization/EventLoop";
import { TaskQueue } from "../visualization/TaskQueue";
import { MicrotaskQueue } from "../visualization/MicrotaskQueue";
import { ExecutionContext } from "../visualization/ExecutionContext";
import { ConsoleOutput } from "../visualization/ConsoleOutput";
import { PlaybackControls } from "../controls/PlaybackControls";
import { useVisualizationStore } from "../../store/useVisualizationStore";
import { motion } from "framer-motion";

export function VisualizationPanel() {
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const hasSteps = executionSteps.length > 0;

  if (!hasSteps) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-linear-to-br from-accent/20 to-purple/20 border border-white/5 flex items-center justify-center">
            <svg
              className="w-8 h-8 text-accent-glow"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
            </svg>
          </div>
          <h2 className="text-lg font-semibold text-gray-300 mb-1">
            JavaScript Visualizer
          </h2>
          <p className="text-sm text-gray-600 max-w-xs">
            Write or paste JavaScript code in the editor and click{" "}
            <span className="text-accent-glow font-medium">Run</span> to
            visualize the execution step by step.
          </p>
          <div className="mt-6 grid grid-cols-3 gap-3 text-center">
            {[
              { label: "Call Stack", color: "text-accent-glow" },
              { label: "Task Queue", color: "text-green-glow" },
              { label: "Microtasks", color: "text-purple-glow" },
            ].map((item) => (
              <div
                key={item.label}
                className="glass-panel rounded-lg px-3 py-2"
              >
                <div className={`text-[10px] font-semibold ${item.color}`}>
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 h-full overflow-y-auto p-1">
      {/* Top row: Call Stack + Web APIs */}
      <div className="grid grid-cols-2 gap-2 min-h-45">
        <CallStack />
        <WebAPIs />
      </div>

      {/* Middle: Event Loop + Queues */}
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <EventLoop />
        <div className="flex flex-col justify-around gap-2">
          <MicrotaskQueue />
          <TaskQueue />
        </div>
      </div>

      {/* Variables */}
      <ExecutionContext />

      {/* Console */}
      <div className="min-h-20 shrink-0">
        <ConsoleOutput />
      </div>

      {/* Playback Controls */}
      <div className="shrink-0 sticky bottom-0">
        <PlaybackControls />
      </div>
    </div>
  );
}
