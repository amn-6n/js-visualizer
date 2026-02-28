export type EventLoopPhase =
  | "idle"
  | "executing_sync"
  | "checking_microtasks"
  | "executing_microtask"
  | "checking_tasks"
  | "executing_task";

export type HighlightType =
  | "execute"
  | "push"
  | "pop"
  | "enqueue"
  | "dequeue"
  | "eventloop"
  | "info";

export interface StackFrameSnapshot {
  id: string;
  name: string;
  variables: Record<string, string>;
  line: number | null;
}

export interface WebAPIEntry {
  id: string;
  type: "timeout" | "interval" | "fetch" | "promise";
  label: string;
  delay?: number;
}

export interface QueueEntry {
  id: string;
  label: string;
  type: string;
}

export interface ExecutionStep {
  stepNumber: number;
  currentLine: number | null;
  description: string;
  callStack: StackFrameSnapshot[];
  webAPIs: WebAPIEntry[];
  taskQueue: QueueEntry[];
  microtaskQueue: QueueEntry[];
  eventLoopPhase: EventLoopPhase;
  consoleOutput: string[];
  highlightType: HighlightType;
}

export class ReturnSignal {
  value: unknown;
  constructor(value: unknown) {
    this.value = value;
  }
}

export class BreakSignal {}
export class ContinueSignal {}

export interface InterpreterFunction {
  __type: "function";
  name: string;
  params: string[];
  body: unknown;
  closureScope: unknown;
  isAsync: boolean;
}

export interface InterpreterPromise {
  __type: "promise";
  id: string;
  status: "pending" | "fulfilled" | "rejected";
  value: unknown;
  onFulfilled: Array<{
    callback: unknown;
    chainedPromise: InterpreterPromise | null;
  }>;
  onRejected: Array<{
    callback: unknown;
    chainedPromise: InterpreterPromise | null;
  }>;
}

export function serializeValue(value: unknown, depth: number = 0): string {
  if (depth > 2) return "...";
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "string") return `"${value}"`;
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return "[]";
    const items = value
      .slice(0, 5)
      .map((v) => serializeValue(v, depth + 1))
      .join(", ");
    return `[${items}${value.length > 5 ? ", ..." : ""}]`;
  }
  const fn = value as Record<string, unknown>;
  if (fn?.__type === "function") {
    return `f ${(fn.name as string) || "anonymous"}()`;
  }
  if (fn?.__type === "promise") {
    const p = value as InterpreterPromise;
    if (p.status === "fulfilled") return `Promise {<fulfilled>: ${serializeValue(p.value, depth + 1)}}`;
    if (p.status === "rejected") return `Promise {<rejected>}`;
    return `Promise {<pending>}`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) return "{}";
    const items = entries
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${serializeValue(v, depth + 1)}`)
      .join(", ");
    return `{${items}${entries.length > 4 ? ", ..." : ""}}`;
  }
  return String(value);
}
