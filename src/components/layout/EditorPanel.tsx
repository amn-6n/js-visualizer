import { EditorControls } from "../editor/EditorControls";
import { CodeEditor } from "../editor/CodeEditor";
import { useVisualizationStore } from "../../store/useVisualizationStore";

export function EditorPanel() {
  const error = useVisualizationStore((s) => s.error);

  return (
    <div className="flex flex-col h-full glass-panel rounded-xl overflow-hidden">
      <EditorControls />
      <CodeEditor />
      {error && (
        <div className="px-3 py-2 bg-red/10 border-t border-red/20 text-xs text-red-glow font-mono">
          {error}
        </div>
      )}
    </div>
  );
}
