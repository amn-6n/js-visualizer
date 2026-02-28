import { useVisualizationStore } from "../../store/useVisualizationStore";
import { usePlayback } from "../../hooks/usePlayback";
import { AnimatedButton } from "../ui/AnimatedButton";

export function PlaybackControls() {
  usePlayback();

  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const isPlaying = useVisualizationStore((s) => s.isPlaying);
  const playbackSpeed = useVisualizationStore((s) => s.playbackSpeed);
  const nextStep = useVisualizationStore((s) => s.nextStep);
  const prevStep = useVisualizationStore((s) => s.prevStep);
  const play = useVisualizationStore((s) => s.play);
  const pause = useVisualizationStore((s) => s.pause);
  const setPlaybackSpeed = useVisualizationStore((s) => s.setPlaybackSpeed);

  const hasSteps = executionSteps.length > 0;
  const atStart = currentStepIndex === 0;
  const atEnd = currentStepIndex >= executionSteps.length - 1;
  const step = hasSteps ? executionSteps[currentStepIndex] : null;

  if (!hasSteps) return null;

  return (
    <div className="glass-panel rounded-xl p-2.5">
      {/* Step description */}
      {step && (
        <div className="mb-2 px-1">
          <div className="text-[11px] text-gray-300 font-mono leading-relaxed">
            {step.description}
          </div>
        </div>
      )}

      {/* Progress bar */}
      <div className="mb-2 px-1">
        <div className="h-1 bg-white/5 rounded-full overflow-hidden">
          <div
            className="h-full bg-linear-to-r from-accent to-cyan rounded-full transition-all duration-200"
            style={{
              width: `${((currentStepIndex + 1) / executionSteps.length) * 100}%`,
            }}
          />
        </div>
        <div className="flex justify-between mt-0.5">
          <span className="text-[9px] text-gray-600">
            Step {currentStepIndex + 1} / {executionSteps.length}
          </span>
          <span className="text-[9px] text-gray-600">{playbackSpeed}x</span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-1.5">
        {/* Prev */}
        <AnimatedButton
          onClick={prevStep}
          disabled={atStart}
          variant="secondary"
          size="sm"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 6h2v12H6zm3.5 6 8.5 6V6z" />
          </svg>
        </AnimatedButton>

        {/* Play/Pause */}
        <AnimatedButton
          onClick={isPlaying ? pause : play}
          disabled={atEnd && !isPlaying}
          variant="primary"
          size="sm"
        >
          {isPlaying ? (
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M6 4h4v16H6zM14 4h4v16h-4z" />
            </svg>
          ) : (
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="currentColor"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
          )}
          {isPlaying ? "Pause" : "Play"}
        </AnimatedButton>

        {/* Next */}
        <AnimatedButton
          onClick={nextStep}
          disabled={atEnd}
          variant="secondary"
          size="sm"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
          </svg>
        </AnimatedButton>

        {/* Divider */}
        <div className="w-px h-5 bg-white/10 mx-1" />

        {/* Speed controls */}
        {[0.5, 1, 2, 4].map((speed) => (
          <button
            key={speed}
            onClick={() => setPlaybackSpeed(speed)}
            className={`text-[10px] px-1.5 py-0.5 rounded transition-all cursor-pointer ${
              playbackSpeed === speed
                ? "bg-accent/20 text-accent-glow font-semibold"
                : "text-gray-600 hover:text-gray-400 hover:bg-white/5"
            }`}
          >
            {speed}x
          </button>
        ))}
      </div>
    </div>
  );
}
