import { Interpreter } from "./interpreter";
import type { ExecutionStep } from "./types";

export type { ExecutionStep } from "./types";
export type {
  EventLoopPhase,
  HighlightType,
  StackFrameSnapshot,
  WebAPIEntry,
  QueueEntry,
} from "./types";

export function executeCode(code: string): ExecutionStep[] {
  const interpreter = new Interpreter();
  return interpreter.execute(code);
}
