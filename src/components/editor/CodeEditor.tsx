import Editor from "@monaco-editor/react";
import { useVisualizationStore } from "../../store/useVisualizationStore";
import { useCallback, useRef, useEffect } from "react";
import type { editor } from "monaco-editor";

export function CodeEditor() {
  const code = useVisualizationStore((s) => s.code);
  const setCode = useVisualizationStore((s) => s.setCode);
  const currentStepIndex = useVisualizationStore((s) => s.currentStepIndex);
  const executionSteps = useVisualizationStore((s) => s.executionSteps);
  const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
  const decorationsRef = useRef<editor.IEditorDecorationsCollection | null>(null);

  const currentStep =
    executionSteps.length > 0 ? executionSteps[currentStepIndex] : null;

  const handleEditorDidMount = useCallback(
    (editorInstance: editor.IStandaloneCodeEditor) => {
      editorRef.current = editorInstance;
      decorationsRef.current = editorInstance.createDecorationsCollection([]);
    },
    []
  );

  // Update line highlighting in an effect
  const highlightLine = currentStep?.currentLine;
  const hasSteps = executionSteps.length > 0;

  useEffect(() => {
    const ed = editorRef.current;
    const decs = decorationsRef.current;
    if (!ed || !decs) return;

    if (highlightLine && hasSteps) {
      decs.set([
        {
          range: {
            startLineNumber: highlightLine,
            startColumn: 1,
            endLineNumber: highlightLine,
            endColumn: 1,
          },
          options: {
            isWholeLine: true,
            className: "highlighted-line",
            glyphMarginClassName: "highlighted-glyph",
          },
        },
      ]);
      ed.revealLineInCenter(highlightLine);
    } else {
      decs.set([]);
    }
  }, [highlightLine, hasSteps]);

  return (
    <div className="flex-1 min-h-0">
      <Editor
        height="100%"
        defaultLanguage="javascript"
        value={code}
        onChange={(v) => setCode(v ?? "")}
        onMount={handleEditorDidMount}
        theme="custom-dark"
        options={{
          minimap: { enabled: false },
          fontSize: 13,
          lineHeight: 20,
          fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
          fontLigatures: true,
          padding: { top: 12, bottom: 12 },
          scrollBeyondLastLine: false,
          smoothScrolling: true,
          cursorBlinking: "smooth",
          cursorSmoothCaretAnimation: "on",
          renderLineHighlight: "none",
          overviewRulerBorder: false,
          hideCursorInOverviewRuler: true,
          overviewRulerLanes: 0,
          scrollbar: {
            vertical: "auto",
            horizontal: "auto",
            verticalScrollbarSize: 6,
            horizontalScrollbarSize: 6,
          },
          glyphMargin: true,
          lineNumbers: "on",
          lineDecorationsWidth: 0,
          lineNumbersMinChars: 3,
          wordWrap: "on",
          tabSize: 2,
          automaticLayout: true,
        }}
        beforeMount={(monaco) => {
          monaco.editor.defineTheme("custom-dark", {
            base: "vs-dark",
            inherit: true,
            rules: [],
            colors: {
              "editor.background": "#0a0a0a",
              "editor.lineHighlightBackground": "#ffffff00",
              "editorGutter.background": "#0a0a0a",
              "editor.selectionBackground": "#3b82f640",
              "editorLineNumber.foreground": "#4a4a4a",
              "editorLineNumber.activeForeground": "#888888",
            },
          });

          // Add CSS for line highlighting
          const style = document.createElement("style");
          style.textContent = `
            .highlighted-line {
              background: rgba(59, 130, 246, 0.15) !important;
              border-left: 2px solid #3b82f6 !important;
            }
            .highlighted-glyph {
              background: transparent;
            }
          `;
          document.head.appendChild(style);
        }}
      />
    </div>
  );
}
