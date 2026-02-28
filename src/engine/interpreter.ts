import { parseCode } from "./parser";
import {
  ReturnSignal,
  BreakSignal,
  ContinueSignal,
  serializeValue,
} from "./types";
import type {
  ExecutionStep,
  EventLoopPhase,
  HighlightType,
  StackFrameSnapshot,
  WebAPIEntry,
  QueueEntry,
  InterpreterFunction,
  InterpreterPromise,
} from "./types";

/* ------------------------------------------------------------------ */
/*  Scope                                                             */
/* ------------------------------------------------------------------ */

class Scope {
  private vars = new Map<string, { value: unknown; kind: string }>();
  parent: Scope | null;

  constructor(parent: Scope | null = null) {
    this.parent = parent;
  }

  define(name: string, value: unknown, kind: string) {
    this.vars.set(name, { value, kind });
  }

  get(name: string): unknown {
    const v = this.vars.get(name);
    if (v !== undefined) return v.value;
    if (this.parent) return this.parent.get(name);
    throw new Error(`${name} is not defined`);
  }

  has(name: string): boolean {
    if (this.vars.has(name)) return true;
    if (this.parent) return this.parent.has(name);
    return false;
  }

  set(name: string, value: unknown): void {
    const v = this.vars.get(name);
    if (v !== undefined) {
      if (v.kind === "const")
        throw new Error("Assignment to constant variable");
      v.value = value;
      return;
    }
    if (this.parent) {
      this.parent.set(name, value);
      return;
    }
    throw new Error(`${name} is not defined`);
  }

  getVariables(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    this.vars.forEach((v, k) => {
      out[k] = v.value;
    });
    return out;
  }
}

/* ------------------------------------------------------------------ */
/*  Interpreter                                                       */
/* ------------------------------------------------------------------ */

const MAX_STEPS = 1500;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ASTNode = any;

export class Interpreter {
  /* ----- state ----- */
  private callStack: { name: string; scope: Scope; line: number | null }[] = [];
  private globalScope!: Scope;
  private webAPIs: (WebAPIEntry & { callback: InterpreterFunction })[] = [];
  private taskQueue: { id: string; label: string; callback: () => void }[] = [];
  private microtaskQueue: { id: string; label: string; callback: () => void }[] = [];
  private consoleOutput: string[] = [];
  private steps: ExecutionStep[] = [];
  private currentLine: number | null = null;
  private eventLoopPhase: EventLoopPhase = "idle";
  private nextId = 1;

  /* ----- public API ----- */

  execute(code: string): ExecutionStep[] {
    this.reset();

    const ast = parseCode(code);

    this.globalScope = new Scope();
    this.setupGlobals(this.globalScope);
    this.callStack.push({
      name: "Global",
      scope: this.globalScope,
      line: null,
    });
    this.eventLoopPhase = "executing_sync";
    this.captureStep("Program start", "info");

    const body = (ast as ASTNode).body as ASTNode[];
    for (const stmt of body) {
      if (this.steps.length >= MAX_STEPS) break;
      this.evaluateNode(stmt);
    }

    // Pop global frame before event loop
    if (
      this.callStack.length > 0 &&
      this.callStack[this.callStack.length - 1].name === "Global"
    ) {
      this.callStack.pop();
      this.captureStep("Synchronous code complete", "pop");
    }

    this.runEventLoop();

    this.eventLoopPhase = "idle";
    this.captureStep("Program complete", "info");

    return this.steps;
  }

  /* ----- reset ----- */

  private reset() {
    this.callStack = [];
    this.webAPIs = [];
    this.taskQueue = [];
    this.microtaskQueue = [];
    this.consoleOutput = [];
    this.steps = [];
    this.currentLine = null;
    this.eventLoopPhase = "idle";
    this.nextId = 1;
  }

  /* ----- globals setup ----- */

  private setupGlobals(scope: Scope) {
    scope.define("undefined", undefined, "const");
    scope.define("null", null, "const");
    scope.define("NaN", NaN, "const");
    scope.define("Infinity", Infinity, "const");
    scope.define("true", true, "const");
    scope.define("false", false, "const");

    scope.define(
      "console",
      { __type: "builtin", name: "console" } as unknown,
      "const"
    );
    scope.define(
      "setTimeout",
      { __type: "builtin", name: "setTimeout" } as unknown,
      "const"
    );
    scope.define(
      "setInterval",
      { __type: "builtin", name: "setInterval" } as unknown,
      "const"
    );
    scope.define(
      "clearTimeout",
      { __type: "builtin", name: "clearTimeout" } as unknown,
      "const"
    );
    scope.define(
      "clearInterval",
      { __type: "builtin", name: "clearInterval" } as unknown,
      "const"
    );
    scope.define(
      "Promise",
      { __type: "builtin", name: "Promise" } as unknown,
      "const"
    );
    scope.define(
      "fetch",
      { __type: "builtin", name: "fetch" } as unknown,
      "const"
    );
    scope.define(
      "parseInt",
      { __type: "builtin", name: "parseInt" } as unknown,
      "const"
    );
    scope.define(
      "parseFloat",
      { __type: "builtin", name: "parseFloat" } as unknown,
      "const"
    );
    scope.define(
      "isNaN",
      { __type: "builtin", name: "isNaN" } as unknown,
      "const"
    );
    scope.define(
      "Math",
      { __type: "builtin", name: "Math" } as unknown,
      "const"
    );
    scope.define(
      "JSON",
      { __type: "builtin", name: "JSON" } as unknown,
      "const"
    );
    scope.define(
      "Array",
      { __type: "builtin", name: "Array" } as unknown,
      "const"
    );
    scope.define(
      "Object",
      { __type: "builtin", name: "Object" } as unknown,
      "const"
    );
    scope.define(
      "String",
      { __type: "builtin", name: "String" } as unknown,
      "const"
    );
    scope.define(
      "Number",
      { __type: "builtin", name: "Number" } as unknown,
      "const"
    );
  }

  /* ----- snapshot ----- */

  private captureStep(description: string, highlightType: HighlightType) {
    if (this.steps.length >= MAX_STEPS) return;

    const callStack: StackFrameSnapshot[] = this.callStack.map((f, i) => ({
      id: `frame-${i}-${this.steps.length}`,
      name: f.name,
      variables: Object.fromEntries(
        Object.entries(f.scope.getVariables())
          .filter(([k, v]) => {
            const t = v as Record<string, unknown>;
            if (t?.__type === "builtin") return false;
            // Hide primitive builtins from Global scope
            const builtinNames = new Set([
              "undefined", "null", "NaN", "Infinity", "true", "false",
            ]);
            if (builtinNames.has(k)) return false;
            return true;
          })
          .map(([k, v]) => [k, serializeValue(v)])
      ),
      line: f.line,
    }));

    const webAPIs: WebAPIEntry[] = this.webAPIs.map((w) => ({
      id: w.id,
      type: w.type,
      label: w.label,
      delay: w.delay,
    }));

    const taskQueue: QueueEntry[] = this.taskQueue.map((t) => ({
      id: t.id,
      label: t.label,
      type: "task",
    }));

    const microtaskQueue: QueueEntry[] = this.microtaskQueue.map((m) => ({
      id: m.id,
      label: m.label,
      type: "microtask",
    }));

    this.steps.push({
      stepNumber: this.steps.length,
      currentLine: this.currentLine,
      description,
      callStack,
      webAPIs,
      taskQueue,
      microtaskQueue,
      eventLoopPhase: this.eventLoopPhase,
      consoleOutput: [...this.consoleOutput],
      highlightType,
    });
  }

  /* ---------------------------------------------------------------- */
  /*  Event Loop                                                      */
  /* ---------------------------------------------------------------- */

  private runEventLoop() {
    let safety = 0;

    // Move all Web API timers to task queue first
    this.processWebAPIs();

    while (
      (this.microtaskQueue.length > 0 || this.taskQueue.length > 0) &&
      safety < 200 &&
      this.steps.length < MAX_STEPS
    ) {
      safety++;

      // 1. Drain microtask queue
      while (
        this.microtaskQueue.length > 0 &&
        this.steps.length < MAX_STEPS
      ) {
        this.eventLoopPhase = "checking_microtasks";
        this.captureStep("Event Loop: checking microtask queue", "eventloop");

        const micro = this.microtaskQueue.shift()!;
        this.eventLoopPhase = "executing_microtask";
        this.captureStep(`Dequeue microtask: ${micro.label}`, "dequeue");

        micro.callback();

        // Process any new Web APIs that were created during microtask
        this.processWebAPIs();
      }

      // 2. Pick one macrotask
      if (this.taskQueue.length > 0 && this.steps.length < MAX_STEPS) {
        this.eventLoopPhase = "checking_tasks";
        this.captureStep("Event Loop: checking task queue", "eventloop");

        const task = this.taskQueue.shift()!;
        this.eventLoopPhase = "executing_task";
        this.captureStep(`Dequeue task: ${task.label}`, "dequeue");

        task.callback();

        // Process any new Web APIs created during task
        this.processWebAPIs();
      }
    }
  }

  private processWebAPIs() {
    // Sort by delay so shorter timeouts go first
    const ready = [...this.webAPIs].sort(
      (a, b) => (a.delay ?? 0) - (b.delay ?? 0)
    );

    for (const entry of ready) {
      this.webAPIs = this.webAPIs.filter((w) => w.id !== entry.id);
      this.taskQueue.push({
        id: entry.id,
        label: entry.label.replace("Web API: ", ""),
        callback: () => {
          this.callFunction(entry.callback, []);
        },
      });
      this.captureStep(
        `Timer complete: ${entry.label} -> Task Queue`,
        "enqueue"
      );
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Node Evaluator (dispatch)                                       */
  /* ---------------------------------------------------------------- */

  private evaluateNode(node: ASTNode): unknown {
    if (!node) return undefined;
    if (this.steps.length >= MAX_STEPS) return undefined;

    if (node.loc) {
      this.currentLine = node.loc.start.line;
    }

    switch (node.type) {
      case "Program":
        return this.evalProgram(node);
      case "VariableDeclaration":
        return this.evalVariableDeclaration(node);
      case "FunctionDeclaration":
        return this.evalFunctionDeclaration(node);
      case "ExpressionStatement":
        return this.evaluateNode(node.expression);
      case "ReturnStatement":
        return this.evalReturnStatement(node);
      case "IfStatement":
        return this.evalIfStatement(node);
      case "ForStatement":
        return this.evalForStatement(node);
      case "WhileStatement":
        return this.evalWhileStatement(node);
      case "DoWhileStatement":
        return this.evalDoWhileStatement(node);
      case "BlockStatement":
        return this.evalBlockStatement(node);
      case "BreakStatement":
        throw new BreakSignal();
      case "ContinueStatement":
        throw new ContinueSignal();
      case "EmptyStatement":
        return undefined;
      case "SwitchStatement":
        return this.evalSwitchStatement(node);

      // Expressions
      case "Literal":
        return node.value;
      case "Identifier":
        return this.evalIdentifier(node);
      case "BinaryExpression":
        return this.evalBinaryExpression(node);
      case "LogicalExpression":
        return this.evalLogicalExpression(node);
      case "UnaryExpression":
        return this.evalUnaryExpression(node);
      case "UpdateExpression":
        return this.evalUpdateExpression(node);
      case "AssignmentExpression":
        return this.evalAssignmentExpression(node);
      case "CallExpression":
        return this.evalCallExpression(node);
      case "MemberExpression":
        return this.evalMemberExpression(node);
      case "ArrayExpression":
        return this.evalArrayExpression(node);
      case "ObjectExpression":
        return this.evalObjectExpression(node);
      case "ArrowFunctionExpression":
        return this.evalArrowFunction(node);
      case "FunctionExpression":
        return this.evalFunctionExpression(node);
      case "ConditionalExpression":
        return this.evalConditionalExpression(node);
      case "TemplateLiteral":
        return this.evalTemplateLiteral(node);
      case "NewExpression":
        return this.evalNewExpression(node);
      case "AwaitExpression":
        return this.evalAwaitExpression(node);
      case "SpreadElement":
        return this.evaluateNode(node.argument);
      case "SequenceExpression":
        return this.evalSequenceExpression(node);
      case "TaggedTemplateExpression":
        return this.evalTemplateLiteral(node.quasi);
      case "ThrowStatement":
        throw this.evaluateNode(node.argument);
      case "TryStatement":
        return this.evalTryStatement(node);

      default:
        return undefined;
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Statement evaluators                                            */
  /* ---------------------------------------------------------------- */

  private evalProgram(node: ASTNode): unknown {
    let result: unknown;
    for (const stmt of node.body) {
      result = this.evaluateNode(stmt);
    }
    return result;
  }

  private evalVariableDeclaration(node: ASTNode): void {
    const kind: string = node.kind;
    const scope = this.currentScope();

    for (const decl of node.declarations) {
      const name = this.getPatternName(decl.id);
      const init = decl.init ? this.evaluateNode(decl.init) : undefined;

      if (decl.id.type === "ObjectPattern") {
        this.destructureObject(decl.id, init as Record<string, unknown>, kind, scope);
      } else if (decl.id.type === "ArrayPattern") {
        this.destructureArray(decl.id, init as unknown[], kind, scope);
      } else {
        scope.define(name, init, kind);
        this.captureStep(
          `Declare ${kind} ${name} = ${serializeValue(init)}`,
          "execute"
        );
      }
    }
  }

  private destructureObject(
    pattern: ASTNode,
    obj: Record<string, unknown>,
    kind: string,
    scope: Scope
  ) {
    for (const prop of pattern.properties) {
      if (prop.type === "RestElement") {
        const name = prop.argument.name;
        scope.define(name, obj, kind);
      } else {
        const key = prop.key.name || prop.key.value;
        const val = obj ? obj[key] : undefined;
        if (prop.value.type === "Identifier") {
          scope.define(prop.value.name, val, kind);
          this.captureStep(
            `Destructure ${kind} ${prop.value.name} = ${serializeValue(val)}`,
            "execute"
          );
        } else if (prop.value.type === "AssignmentPattern") {
          const actual = val !== undefined ? val : this.evaluateNode(prop.value.right);
          scope.define(prop.value.left.name, actual, kind);
          this.captureStep(
            `Destructure ${kind} ${prop.value.left.name} = ${serializeValue(actual)}`,
            "execute"
          );
        }
      }
    }
  }

  private destructureArray(
    pattern: ASTNode,
    arr: unknown[],
    kind: string,
    scope: Scope
  ) {
    for (let i = 0; i < pattern.elements.length; i++) {
      const el = pattern.elements[i];
      if (!el) continue;
      if (el.type === "RestElement") {
        scope.define(el.argument.name, arr ? arr.slice(i) : [], kind);
      } else if (el.type === "Identifier") {
        const val = arr ? arr[i] : undefined;
        scope.define(el.name, val, kind);
        this.captureStep(
          `Destructure ${kind} ${el.name} = ${serializeValue(val)}`,
          "execute"
        );
      } else if (el.type === "AssignmentPattern") {
        const val = arr ? arr[i] : undefined;
        const actual = val !== undefined ? val : this.evaluateNode(el.right);
        scope.define(el.left.name, actual, kind);
      }
    }
  }

  private getPatternName(node: ASTNode): string {
    if (node.type === "Identifier") return node.name;
    if (node.type === "ObjectPattern") return "{...}";
    if (node.type === "ArrayPattern") return "[...]";
    return "?";
  }

  private evalFunctionDeclaration(node: ASTNode): void {
    const fn: InterpreterFunction = {
      __type: "function",
      name: node.id?.name ?? "anonymous",
      params: node.params.map((p: ASTNode) => this.getParamName(p)),
      body: node.body,
      closureScope: this.currentScope(),
      isAsync: !!node.async,
    };
    this.currentScope().define(fn.name, fn, "var");
    this.captureStep(`Declare function ${fn.name}()`, "execute");
  }

  private getParamName(param: ASTNode): string {
    if (param.type === "Identifier") return param.name;
    if (param.type === "AssignmentPattern") return param.left.name;
    if (param.type === "RestElement") return `...${param.argument.name}`;
    return "_";
  }

  private evalReturnStatement(node: ASTNode): never {
    const value = node.argument ? this.evaluateNode(node.argument) : undefined;
    throw new ReturnSignal(value);
  }

  private evalIfStatement(node: ASTNode): unknown {
    const test = this.evaluateNode(node.test);
    if (test) {
      return this.evaluateNode(node.consequent);
    } else if (node.alternate) {
      return this.evaluateNode(node.alternate);
    }
    return undefined;
  }

  private evalForStatement(node: ASTNode): void {
    const loopScope = new Scope(this.currentScope());
    this.pushScopeFrame(loopScope);

    if (node.init) {
      if (node.init.type === "VariableDeclaration") {
        for (const decl of node.init.declarations) {
          const val = decl.init ? this.evaluateNode(decl.init) : undefined;
          loopScope.define(decl.id.name, val, node.init.kind);
        }
      } else {
        this.evaluateNode(node.init);
      }
    }

    let iterations = 0;
    while (iterations < 500 && this.steps.length < MAX_STEPS) {
      if (node.test) {
        const test = this.evaluateNode(node.test);
        if (!test) break;
      }
      try {
        this.evaluateNode(node.body);
      } catch (e) {
        if (e instanceof BreakSignal) break;
        if (e instanceof ContinueSignal) {
          /* continue */
        } else throw e;
      }
      if (node.update) this.evaluateNode(node.update);
      iterations++;
    }

    this.popScopeFrame();
  }

  private evalWhileStatement(node: ASTNode): void {
    let iterations = 0;
    while (iterations < 500 && this.steps.length < MAX_STEPS) {
      const test = this.evaluateNode(node.test);
      if (!test) break;
      try {
        this.evaluateNode(node.body);
      } catch (e) {
        if (e instanceof BreakSignal) break;
        if (e instanceof ContinueSignal) {
          /* continue */
        } else throw e;
      }
      iterations++;
    }
  }

  private evalDoWhileStatement(node: ASTNode): void {
    let iterations = 0;
    do {
      if (iterations >= 500 || this.steps.length >= MAX_STEPS) break;
      try {
        this.evaluateNode(node.body);
      } catch (e) {
        if (e instanceof BreakSignal) break;
        if (e instanceof ContinueSignal) {
          /* continue */
        } else throw e;
      }
      iterations++;
    } while (this.evaluateNode(node.test));
  }

  private evalBlockStatement(node: ASTNode): unknown {
    const blockScope = new Scope(this.currentScope());
    this.pushScopeFrame(blockScope);
    let result: unknown;
    for (const stmt of node.body) {
      result = this.evaluateNode(stmt);
    }
    this.popScopeFrame();
    return result;
  }

  private evalSwitchStatement(node: ASTNode): void {
    const disc = this.evaluateNode(node.discriminant);
    let matched = false;
    try {
      for (const c of node.cases) {
        if (!matched && c.test !== null) {
          const testVal = this.evaluateNode(c.test);
          if (disc !== testVal) continue;
        }
        if (c.test !== null || matched) matched = true;
        else if (c.test === null) matched = true;
        if (matched) {
          for (const stmt of c.consequent) {
            this.evaluateNode(stmt);
          }
        }
      }
    } catch (e) {
      if (!(e instanceof BreakSignal)) throw e;
    }
  }

  private evalTryStatement(node: ASTNode): unknown {
    try {
      return this.evalBlockStatement(node.block);
    } catch (e) {
      if (e instanceof ReturnSignal) throw e;
      if (e instanceof BreakSignal) throw e;
      if (e instanceof ContinueSignal) throw e;
      if (node.handler) {
        const catchScope = new Scope(this.currentScope());
        if (node.handler.param) {
          catchScope.define(node.handler.param.name, e, "let");
        }
        this.pushScopeFrame(catchScope);
        const result = this.evalBlockStatement(node.handler.body);
        this.popScopeFrame();
        return result;
      }
    } finally {
      if (node.finalizer) {
        this.evalBlockStatement(node.finalizer);
      }
    }
    return undefined;
  }

  /* ---------------------------------------------------------------- */
  /*  Expression evaluators                                           */
  /* ---------------------------------------------------------------- */

  private evalIdentifier(node: ASTNode): unknown {
    const name: string = node.name;
    if (name === "undefined") return undefined;
    if (name === "null") return null;
    if (name === "true") return true;
    if (name === "false") return false;
    return this.currentScope().get(name);
  }

  private evalBinaryExpression(node: ASTNode): unknown {
    const left = this.evaluateNode(node.left) as number;
    const right = this.evaluateNode(node.right) as number;
    switch (node.operator) {
      case "+":
        return (left as unknown as string) + (right as unknown as string);
      case "-":
        return left - right;
      case "*":
        return left * right;
      case "/":
        return left / right;
      case "%":
        return left % right;
      case "**":
        return left ** right;
      case "==":
        return left == right;
      case "!=":
        return left != right;
      case "===":
        return left === right;
      case "!==":
        return left !== right;
      case "<":
        return left < right;
      case "<=":
        return left <= right;
      case ">":
        return left > right;
      case ">=":
        return left >= right;
      case "&":
        return left & right;
      case "|":
        return left | right;
      case "^":
        return left ^ right;
      case "<<":
        return left << right;
      case ">>":
        return left >> right;
      case ">>>":
        return left >>> right;
      case "instanceof":
        return false;
      case "in":
        return typeof right === "object" && right !== null
          ? (node.left.name ?? node.left.value) in (right as Record<string, unknown>)
          : false;
      default:
        return undefined;
    }
  }

  private evalLogicalExpression(node: ASTNode): unknown {
    const left = this.evaluateNode(node.left);
    switch (node.operator) {
      case "&&":
        return left ? this.evaluateNode(node.right) : left;
      case "||":
        return left ? left : this.evaluateNode(node.right);
      case "??":
        return left != null ? left : this.evaluateNode(node.right);
      default:
        return undefined;
    }
  }

  private evalUnaryExpression(node: ASTNode): unknown {
    if (node.operator === "typeof") {
      if (node.argument.type === "Identifier") {
        try {
          return typeof this.currentScope().get(node.argument.name);
        } catch {
          return "undefined";
        }
      }
      return typeof this.evaluateNode(node.argument);
    }
    const arg = this.evaluateNode(node.argument);
    switch (node.operator) {
      case "-":
        return -(arg as number);
      case "+":
        return +(arg as number);
      case "!":
        return !arg;
      case "~":
        return ~(arg as number);
      case "void":
        return undefined;
      default:
        return undefined;
    }
  }

  private evalUpdateExpression(node: ASTNode): unknown {
    const name = node.argument.name;
    const old = this.currentScope().get(name) as number;
    const newVal = node.operator === "++" ? old + 1 : old - 1;
    this.currentScope().set(name, newVal);
    return node.prefix ? newVal : old;
  }

  private evalAssignmentExpression(node: ASTNode): unknown {
    const value = this.evaluateNode(node.right);

    if (node.left.type === "Identifier") {
      const name = node.left.name;
      let final: unknown;
      switch (node.operator) {
        case "=":
          final = value;
          break;
        case "+=":
          final =
            (this.currentScope().get(name) as number) + (value as number);
          break;
        case "-=":
          final =
            (this.currentScope().get(name) as number) - (value as number);
          break;
        case "*=":
          final =
            (this.currentScope().get(name) as number) * (value as number);
          break;
        case "/=":
          final =
            (this.currentScope().get(name) as number) / (value as number);
          break;
        case "%=":
          final =
            (this.currentScope().get(name) as number) % (value as number);
          break;
        default:
          final = value;
      }
      this.currentScope().set(name, final);
      this.captureStep(
        `Assign ${name} = ${serializeValue(final)}`,
        "execute"
      );
      return final;
    }

    if (node.left.type === "MemberExpression") {
      const obj = this.evaluateNode(node.left.object) as Record<
        string,
        unknown
      >;
      const prop = node.left.computed
        ? this.evaluateNode(node.left.property)
        : node.left.property.name;
      if (obj && typeof obj === "object") {
        (obj as Record<string, unknown>)[prop as string] = value;
      }
      return value;
    }

    return value;
  }

  /* ---------------------------------------------------------------- */
  /*  Call Expression                                                  */
  /* ---------------------------------------------------------------- */

  private evalCallExpression(node: ASTNode): unknown {
    // Handle member expression calls (obj.method())
    if (node.callee.type === "MemberExpression") {
      return this.evalMethodCall(node);
    }

    const callee = this.evaluateNode(node.callee);
    const args = node.arguments.map((a: ASTNode) => this.evaluateNode(a));

    // Builtin functions
    const builtin = callee as Record<string, unknown>;
    if (builtin?.__type === "builtin") {
      return this.callBuiltin(builtin.name as string, args, node);
    }

    // User-defined functions
    const fn = callee as InterpreterFunction;
    if (fn?.__type === "function") {
      if (fn.isAsync) {
        return this.callAsyncFunction(fn, args);
      }
      return this.callFunction(fn, args);
    }

    return undefined;
  }

  private evalMethodCall(node: ASTNode): unknown {
    const obj = this.evaluateNode(node.callee.object);
    const prop = node.callee.computed
      ? (this.evaluateNode(node.callee.property) as string)
      : (node.callee.property.name as string);
    const args = node.arguments.map((a: ASTNode) => this.evaluateNode(a));

    // console.log
    const builtin = obj as Record<string, unknown>;
    if (builtin?.__type === "builtin" && builtin.name === "console") {
      if (prop === "log" || prop === "info" || prop === "warn" || prop === "error") {
        const output = args.map((a: unknown) => serializeValue(a)).join(" ");
        this.consoleOutput.push(output);
        this.captureStep(`console.${prop}(${output})`, "execute");
        return undefined;
      }
    }

    // Promise methods
    const promise = obj as InterpreterPromise;
    if (promise?.__type === "promise") {
      return this.handlePromiseMethod(promise, prop, args);
    }

    // Promise static methods
    if (builtin?.__type === "builtin" && builtin.name === "Promise") {
      return this.handlePromiseStaticMethod(prop, args);
    }

    // Math methods
    if (builtin?.__type === "builtin" && builtin.name === "Math") {
      return this.handleMathMethod(prop, args);
    }

    // JSON methods
    if (builtin?.__type === "builtin" && builtin.name === "JSON") {
      if (prop === "stringify") return JSON.stringify(args[0]);
      if (prop === "parse")
        return typeof args[0] === "string" ? JSON.parse(args[0]) : args[0];
    }

    // Array methods
    if (builtin?.__type === "builtin" && builtin.name === "Array") {
      if (prop === "isArray") return Array.isArray(args[0]);
    }

    // String/Number constructors
    if (builtin?.__type === "builtin") {
      if (builtin.name === "String") return String(args[0]);
      if (builtin.name === "Number") return Number(args[0]);
    }

    // Array instance methods
    if (Array.isArray(obj)) {
      return this.handleArrayMethod(obj, prop, args);
    }

    // String instance methods
    if (typeof obj === "string") {
      return this.handleStringMethod(obj, prop, args);
    }

    // Object method call
    if (typeof obj === "object" && obj !== null) {
      const method = (obj as Record<string, unknown>)[prop];
      const fn = method as InterpreterFunction;
      if (fn?.__type === "function") {
        return this.callFunction(fn, args);
      }
    }

    return undefined;
  }

  /* ---------------------------------------------------------------- */
  /*  Function Calls                                                   */
  /* ---------------------------------------------------------------- */

  private callFunction(fn: InterpreterFunction, args: unknown[]): unknown {
    const scope = new Scope(fn.closureScope as Scope);
    const params = fn.params;

    for (let i = 0; i < params.length; i++) {
      const paramName = params[i];
      if (paramName.startsWith("...")) {
        scope.define(paramName.slice(3), args.slice(i), "let");
      } else {
        scope.define(paramName, args[i], "let");
      }
    }

    const displayName = fn.name || "anonymous";
    this.callStack.push({
      name: displayName,
      scope,
      line: (fn.body as ASTNode)?.loc?.start?.line ?? null,
    });
    this.captureStep(`Call ${displayName}()`, "push");

    let result: unknown;
    try {
      const body = fn.body as ASTNode;
      if (body.type === "BlockStatement") {
        for (const stmt of body.body) {
          this.evaluateNode(stmt);
        }
      } else {
        result = this.evaluateNode(body);
      }
    } catch (e) {
      if (e instanceof ReturnSignal) {
        result = e.value;
      } else {
        this.callStack.pop();
        this.captureStep(`${displayName}() threw error`, "pop");
        throw e;
      }
    }

    this.callStack.pop();
    this.captureStep(
      `Return from ${displayName}()${result !== undefined ? ` -> ${serializeValue(result)}` : ""}`,
      "pop"
    );

    return result;
  }

  private callAsyncFunction(
    fn: InterpreterFunction,
    args: unknown[]
  ): InterpreterPromise {
    const asyncPromise = this.createPromise();
    const scope = new Scope(fn.closureScope as Scope);

    for (let i = 0; i < fn.params.length; i++) {
      const paramName = fn.params[i];
      if (paramName.startsWith("...")) {
        scope.define(paramName.slice(3), args.slice(i), "let");
      } else {
        scope.define(paramName, args[i], "let");
      }
    }

    const displayName = fn.name || "async anonymous";
    this.callStack.push({
      name: displayName,
      scope,
      line: (fn.body as ASTNode)?.loc?.start?.line ?? null,
    });
    this.captureStep(`Call async ${displayName}()`, "push");

    const body = fn.body as ASTNode;
    const statements =
      body.type === "BlockStatement" ? body.body : [body];

    this.executeAsyncSegment(
      displayName,
      scope,
      statements,
      0,
      asyncPromise
    );

    return asyncPromise;
  }

  private executeAsyncSegment(
    name: string,
    scope: Scope,
    statements: ASTNode[],
    startIdx: number,
    asyncPromise: InterpreterPromise
  ) {
    // If not already on call stack, push
    const onStack = this.callStack.some((f) => f.scope === scope);
    if (!onStack) {
      this.callStack.push({
        name,
        scope,
        line: statements[startIdx]?.loc?.start?.line ?? null,
      });
      this.captureStep(`Resume async ${name}()`, "push");
    }

    for (let i = startIdx; i < statements.length; i++) {
      const stmt = statements[i];

      // Check if this is an await expression
      const awaitNode = this.findAwaitInStatement(stmt);
      if (awaitNode) {
        // Execute any pre-await logic in the statement, then handle await
        const awaited = this.evaluatePreAwait(stmt, awaitNode);
        const promise =
          (awaited as InterpreterPromise)?.__type === "promise"
            ? (awaited as InterpreterPromise)
            : this.createResolvedPromise(awaited);

        // Suspend: pop from call stack
        this.callStack = this.callStack.filter((f) => f.scope !== scope);
        this.captureStep(`await: ${name}() suspended`, "pop");

        // Schedule resumption
        const resume = (resolvedValue: unknown) => {
          // Store await result in scope
          this.storeAwaitResult(stmt, awaitNode, scope, resolvedValue);

          // Execute remaining post-await logic in current statement
          this.finishPostAwait(stmt, awaitNode, scope);

          // Continue with remaining statements
          this.executeAsyncSegment(
            name,
            scope,
            statements,
            i + 1,
            asyncPromise
          );
        };

        if (promise.status === "fulfilled") {
          const id = `microtask-${this.nextId++}`;
          this.microtaskQueue.push({
            id,
            label: `Resume ${name}`,
            callback: () => resume(promise.value),
          });
          this.captureStep(
            `Schedule microtask: resume ${name}()`,
            "enqueue"
          );
        } else {
          promise.onFulfilled.push({
            callback: {
              __type: "function",
              name: `resume_${name}`,
              params: ["value"],
              body: null,
              closureScope: scope,
              isAsync: false,
              __nativeCallback: resume,
            } as unknown,
            chainedPromise: null,
          });
        }

        return; // Don't continue - will resume via microtask
      }

      // Normal statement
      try {
        this.evaluateNode(stmt);
      } catch (e) {
        if (e instanceof ReturnSignal) {
          this.callStack = this.callStack.filter((f) => f.scope !== scope);
          this.captureStep(`Return from async ${name}()`, "pop");
          this.resolvePromise(asyncPromise, e.value);
          return;
        }
        throw e;
      }
    }

    // Function completed
    this.callStack = this.callStack.filter((f) => f.scope !== scope);
    this.captureStep(`Return from async ${name}()`, "pop");
    this.resolvePromise(asyncPromise, undefined);
  }

  private findAwaitInStatement(stmt: ASTNode): ASTNode | null {
    if (!stmt) return null;
    if (stmt.type === "AwaitExpression") return stmt;

    // Check in variable declaration init
    if (stmt.type === "VariableDeclaration") {
      for (const decl of stmt.declarations) {
        if (decl.init?.type === "AwaitExpression") return decl.init;
      }
    }

    // Check in expression statement
    if (stmt.type === "ExpressionStatement") {
      if (stmt.expression?.type === "AwaitExpression") return stmt.expression;
      // Check in assignment: x = await ...
      if (
        stmt.expression?.type === "AssignmentExpression" &&
        stmt.expression.right?.type === "AwaitExpression"
      )
        return stmt.expression.right;
    }

    // Check in return statement
    if (stmt.type === "ReturnStatement" && stmt.argument?.type === "AwaitExpression") {
      return stmt.argument;
    }

    return null;
  }

  private evaluatePreAwait(_stmt: ASTNode, awaitNode: ASTNode): unknown {
    // Evaluate the await's argument to get the promise
    return this.evaluateNode(awaitNode.argument);
  }

  private storeAwaitResult(
    stmt: ASTNode,
    _awaitNode: ASTNode,
    scope: Scope,
    value: unknown
  ) {
    if (stmt.type === "VariableDeclaration") {
      const decl = stmt.declarations[0];
      scope.define(decl.id.name, value, stmt.kind);
      this.captureStep(
        `Declare ${stmt.kind} ${decl.id.name} = ${serializeValue(value)}`,
        "execute"
      );
    } else if (
      stmt.type === "ExpressionStatement" &&
      stmt.expression?.type === "AssignmentExpression"
    ) {
      const name = stmt.expression.left.name;
      scope.set(name, value);
      this.captureStep(`Assign ${name} = ${serializeValue(value)}`, "execute");
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  private finishPostAwait(
    _stmt: ASTNode,
    _awaitNode: ASTNode,
    _scope: Scope
  ) {
    // For return statements, the value was already resolved by the calling segment
  }

  private evalAwaitExpression(node: ASTNode): unknown {
    // This handles await when encountered outside of async segment tracking
    const value = this.evaluateNode(node.argument);
    if ((value as InterpreterPromise)?.__type === "promise") {
      return (value as InterpreterPromise).value;
    }
    return value;
  }

  /* ---------------------------------------------------------------- */
  /*  Builtins                                                         */
  /* ---------------------------------------------------------------- */

  private callBuiltin(
    name: string,
    args: unknown[],
    _node: ASTNode
  ): unknown {
    switch (name) {
      case "setTimeout": {
        const callback = args[0] as InterpreterFunction;
        const delay = (args[1] as number) || 0;
        const id = `timer-${this.nextId++}`;
        this.webAPIs.push({
          id,
          type: "timeout",
          label: `setTimeout(${delay}ms)`,
          delay,
          callback,
        });
        this.captureStep(
          `setTimeout registered (${delay}ms) -> Web APIs`,
          "enqueue"
        );
        return id;
      }

      case "setInterval": {
        const callback = args[0] as InterpreterFunction;
        const delay = (args[1] as number) || 0;
        const id = `interval-${this.nextId++}`;
        this.webAPIs.push({
          id,
          type: "interval",
          label: `setInterval(${delay}ms)`,
          delay,
          callback,
        });
        this.captureStep(`setInterval registered (${delay}ms) -> Web APIs`, "enqueue");
        return id;
      }

      case "clearTimeout":
      case "clearInterval": {
        const id = args[0] as string;
        this.webAPIs = this.webAPIs.filter((w) => w.id !== id);
        this.taskQueue = this.taskQueue.filter((t) => t.id !== id);
        return undefined;
      }

      case "parseInt":
        return parseInt(args[0] as string, (args[1] as number) || 10);
      case "parseFloat":
        return parseFloat(args[0] as string);
      case "isNaN":
        return isNaN(args[0] as number);

      case "fetch": {
        // Mock fetch - returns a resolved promise with mock data
        const url = args[0] as string;
        const mockData = { url, status: 200, data: "Mock response" };
        const promise = this.createPromise();
        const id = `fetch-${this.nextId++}`;
        this.webAPIs.push({
          id,
          type: "fetch",
          label: `fetch("${url || "/api"}")`,
          delay: 0,
          callback: {
            __type: "function",
            name: "fetch_resolve",
            params: [],
            body: { type: "BlockStatement", body: [] },
            closureScope: this.currentScope(),
            isAsync: false,
          } as InterpreterFunction,
        });
        this.captureStep(`fetch("${url || "/api"}") -> Web APIs`, "enqueue");

        // Schedule resolution
        this.microtaskQueue.push({
          id: `microtask-${this.nextId++}`,
          label: "fetch resolve",
          callback: () => {
            this.webAPIs = this.webAPIs.filter((w) => w.id !== id);
            this.resolvePromise(promise, mockData);
          },
        });

        return promise;
      }

      default:
        return undefined;
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Promise Handling                                                 */
  /* ---------------------------------------------------------------- */

  private createPromise(): InterpreterPromise {
    return {
      __type: "promise",
      id: `promise-${this.nextId++}`,
      status: "pending",
      value: undefined,
      onFulfilled: [],
      onRejected: [],
    };
  }

  private createResolvedPromise(value: unknown): InterpreterPromise {
    return {
      __type: "promise",
      id: `promise-${this.nextId++}`,
      status: "fulfilled",
      value,
      onFulfilled: [],
      onRejected: [],
    };
  }

  private resolvePromise(promise: InterpreterPromise, value: unknown) {
    if (promise.status !== "pending") return;
    promise.status = "fulfilled";
    promise.value = value;

    for (const handler of promise.onFulfilled) {
      const cb = handler.callback as InterpreterFunction & {
        __nativeCallback?: (v: unknown) => void;
      };
      const chained = handler.chainedPromise;

      if (cb.__nativeCallback) {
        const id = `microtask-${this.nextId++}`;
        this.microtaskQueue.push({
          id,
          label: cb.name || ".then() callback",
          callback: () => cb.__nativeCallback!(value),
        });
      } else if (cb.__type === "function") {
        const id = `microtask-${this.nextId++}`;
        this.microtaskQueue.push({
          id,
          label: cb.name || ".then() callback",
          callback: () => {
            const result = this.callFunction(cb, [value]);
            if (chained) {
              this.resolvePromise(chained, result);
            }
          },
        });
      }
    }
    promise.onFulfilled = [];
  }

  private handlePromiseMethod(
    promise: InterpreterPromise,
    method: string,
    args: unknown[]
  ): unknown {
    if (method === "then") {
      const onFulfilled = args[0] as InterpreterFunction | undefined;
      const onRejected = args[1] as InterpreterFunction | undefined;
      const chained = this.createPromise();

      if (onFulfilled) {
        if (promise.status === "fulfilled") {
          const id = `microtask-${this.nextId++}`;
          this.microtaskQueue.push({
            id,
            label: onFulfilled.name || ".then() callback",
            callback: () => {
              const result = this.callFunction(onFulfilled, [promise.value]);
              this.resolvePromise(chained, result);
            },
          });
          this.captureStep(
            `Promise.then() -> microtask queue${onFulfilled.name ? ` (${onFulfilled.name})` : ""}`,
            "enqueue"
          );
        } else {
          promise.onFulfilled.push({
            callback: onFulfilled,
            chainedPromise: chained,
          });
        }
      }

      if (onRejected) {
        if (promise.status === "rejected") {
          const id = `microtask-${this.nextId++}`;
          this.microtaskQueue.push({
            id,
            label: onRejected.name || ".catch() callback",
            callback: () => {
              const result = this.callFunction(onRejected, [promise.value]);
              this.resolvePromise(chained, result);
            },
          });
        } else {
          promise.onRejected.push({
            callback: onRejected,
            chainedPromise: chained,
          });
        }
      }

      return chained;
    }

    if (method === "catch") {
      return this.handlePromiseMethod(promise, "then", [undefined, args[0]]);
    }

    if (method === "finally") {
      const callback = args[0] as InterpreterFunction;
      const chained = this.createPromise();
      const wrapped: InterpreterFunction = {
        __type: "function",
        name: callback?.name || "finally",
        params: [],
        body: callback?.body ?? { type: "BlockStatement", body: [] },
        closureScope: callback?.closureScope ?? this.currentScope(),
        isAsync: false,
      };

      if (promise.status !== "pending") {
        const id = `microtask-${this.nextId++}`;
        this.microtaskQueue.push({
          id,
          label: ".finally() callback",
          callback: () => {
            this.callFunction(wrapped, []);
            this.resolvePromise(chained, promise.value);
          },
        });
      } else {
        promise.onFulfilled.push({
          callback: wrapped,
          chainedPromise: chained,
        });
      }

      return chained;
    }

    return undefined;
  }

  private handlePromiseStaticMethod(
    method: string,
    args: unknown[]
  ): unknown {
    if (method === "resolve") {
      const promise = this.createResolvedPromise(args[0]);
      this.captureStep(
        `Promise.resolve(${serializeValue(args[0])})`,
        "execute"
      );
      return promise;
    }
    if (method === "reject") {
      const promise = this.createPromise();
      promise.status = "rejected";
      promise.value = args[0];
      return promise;
    }
    return undefined;
  }

  private evalNewExpression(node: ASTNode): unknown {
    const callee = this.evaluateNode(node.callee);
    const args = node.arguments.map((a: ASTNode) => this.evaluateNode(a));
    const builtin = callee as Record<string, unknown>;

    if (builtin?.__type === "builtin" && builtin.name === "Promise") {
      const promise = this.createPromise();
      const executor = args[0] as InterpreterFunction;

      if (executor?.__type === "function") {
        const promiseRef = promise;

        const rejectFn: InterpreterFunction = {
          __type: "function",
          name: "reject",
          params: ["reason"],
          body: null,
          closureScope: this.currentScope(),
          isAsync: false,
        };

        const executorScope = new Scope(executor.closureScope as Scope);
        executorScope.define(
          executor.params[0] || "resolve",
          {
            __type: "function",
            name: "resolve",
            params: ["value"],
            body: { type: "BlockStatement", body: [] },
            closureScope: this.currentScope(),
            isAsync: false,
            __nativeCallback: (val: unknown) => {
              this.resolvePromise(promiseRef, val);
            },
          } as unknown,
          "const"
        );
        executorScope.define(
          executor.params[1] || "reject",
          rejectFn,
          "const"
        );

        // Execute the executor synchronously
        this.callStack.push({
          name: "Promise executor",
          scope: executorScope,
          line: (executor.body as ASTNode)?.loc?.start?.line ?? null,
        });
        this.captureStep("new Promise() - executing executor", "push");

        try {
          const body = executor.body as ASTNode;
          if (body?.type === "BlockStatement") {
            for (const stmt of body.body) {
              this.evaluateNode(stmt);
            }
          } else if (body) {
            this.evaluateNode(body);
          }
        } catch (e) {
          if (e instanceof ReturnSignal) {
            // ignore return in executor
          } else throw e;
        }

        this.callStack.pop();
        this.captureStep("Promise executor complete", "pop");

        void rejectFn;
      }

      return promise;
    }

    // Generic new expression - create plain object
    const fn = callee as InterpreterFunction;
    if (fn?.__type === "function") {
      const obj: Record<string, unknown> = {};
      const scope = new Scope(fn.closureScope as Scope);
      for (let i = 0; i < fn.params.length; i++) {
        scope.define(fn.params[i], args[i], "let");
      }
      scope.define("this", obj, "const");

      this.callStack.push({
        name: `new ${fn.name}()`,
        scope,
        line: (fn.body as ASTNode)?.loc?.start?.line ?? null,
      });

      try {
        const body = fn.body as ASTNode;
        if (body.type === "BlockStatement") {
          for (const stmt of body.body) {
            this.evaluateNode(stmt);
          }
        }
      } catch (e) {
        if (!(e instanceof ReturnSignal)) throw e;
      }

      this.callStack.pop();
      return obj;
    }

    return {};
  }

  /* ---------------------------------------------------------------- */
  /*  Array / String / Math helpers                                    */
  /* ---------------------------------------------------------------- */

  private handleArrayMethod(
    arr: unknown[],
    method: string,
    args: unknown[]
  ): unknown {
    switch (method) {
      case "push":
        return arr.push(...args);
      case "pop":
        return arr.pop();
      case "shift":
        return arr.shift();
      case "unshift":
        return arr.unshift(...args);
      case "slice":
        return arr.slice(args[0] as number, args[1] as number);
      case "splice":
        return arr.splice(
          args[0] as number,
          args[1] as number,
          ...args.slice(2)
        );
      case "concat":
        return arr.concat(...(args as unknown[][]));
      case "join":
        return arr.join(args[0] as string);
      case "indexOf":
        return arr.indexOf(args[0]);
      case "includes":
        return arr.includes(args[0]);
      case "reverse":
        return arr.reverse();
      case "length":
        return arr.length;
      case "map": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          return arr.map((item, idx) => this.callFunction(fn, [item, idx, arr]));
        }
        return arr;
      }
      case "filter": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          return arr.filter((item, idx) => this.callFunction(fn, [item, idx, arr]));
        }
        return arr;
      }
      case "reduce": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          let acc = args[1];
          for (let i = acc === undefined ? 1 : 0; i < arr.length; i++) {
            if (acc === undefined) acc = arr[0];
            acc = this.callFunction(fn, [acc, arr[i], i, arr]);
          }
          return acc;
        }
        return undefined;
      }
      case "forEach": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          arr.forEach((item, idx) => this.callFunction(fn, [item, idx, arr]));
        }
        return undefined;
      }
      case "find": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          return arr.find((item, idx) =>
            this.callFunction(fn, [item, idx, arr])
          );
        }
        return undefined;
      }
      case "some": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          return arr.some((item, idx) =>
            this.callFunction(fn, [item, idx, arr]) as boolean
          );
        }
        return false;
      }
      case "every": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          return arr.every((item, idx) =>
            this.callFunction(fn, [item, idx, arr]) as boolean
          );
        }
        return true;
      }
      case "flat":
        return arr.flat(args[0] as number);
      case "sort": {
        const fn = args[0] as InterpreterFunction;
        if (fn?.__type === "function") {
          return [...arr].sort((a, b) =>
            this.callFunction(fn, [a, b]) as number
          );
        }
        return [...arr].sort();
      }
      default:
        return undefined;
    }
  }

  private handleStringMethod(
    str: string,
    method: string,
    args: unknown[]
  ): unknown {
    switch (method) {
      case "split":
        return str.split(args[0] as string);
      case "slice":
        return str.slice(args[0] as number, args[1] as number);
      case "substring":
        return str.substring(args[0] as number, args[1] as number);
      case "toLowerCase":
        return str.toLowerCase();
      case "toUpperCase":
        return str.toUpperCase();
      case "trim":
        return str.trim();
      case "indexOf":
        return str.indexOf(args[0] as string);
      case "includes":
        return str.includes(args[0] as string);
      case "replace":
        return str.replace(args[0] as string, args[1] as string);
      case "charAt":
        return str.charAt(args[0] as number);
      case "charCodeAt":
        return str.charCodeAt(args[0] as number);
      case "startsWith":
        return str.startsWith(args[0] as string);
      case "endsWith":
        return str.endsWith(args[0] as string);
      case "repeat":
        return str.repeat(args[0] as number);
      case "padStart":
        return str.padStart(args[0] as number, args[1] as string);
      case "padEnd":
        return str.padEnd(args[0] as number, args[1] as string);
      default:
        return undefined;
    }
  }

  private handleMathMethod(method: string, args: unknown[]): unknown {
    const nums = args as number[];
    switch (method) {
      case "floor":
        return Math.floor(nums[0]);
      case "ceil":
        return Math.ceil(nums[0]);
      case "round":
        return Math.round(nums[0]);
      case "abs":
        return Math.abs(nums[0]);
      case "max":
        return Math.max(...nums);
      case "min":
        return Math.min(...nums);
      case "random":
        return Math.random();
      case "sqrt":
        return Math.sqrt(nums[0]);
      case "pow":
        return Math.pow(nums[0], nums[1]);
      case "log":
        return Math.log(nums[0]);
      case "trunc":
        return Math.trunc(nums[0]);
      case "sign":
        return Math.sign(nums[0]);
      default:
        return undefined;
    }
  }

  /* ---------------------------------------------------------------- */
  /*  Remaining expression evaluators                                  */
  /* ---------------------------------------------------------------- */

  private evalMemberExpression(node: ASTNode): unknown {
    const obj = this.evaluateNode(node.object);
    const prop = node.computed
      ? this.evaluateNode(node.property)
      : node.property.name;

    if (obj === null || obj === undefined) return undefined;

    // length property
    if (prop === "length") {
      if (Array.isArray(obj)) return obj.length;
      if (typeof obj === "string") return obj.length;
    }

    // Array/string index access
    if (typeof prop === "number" || (typeof prop === "string" && !isNaN(Number(prop)))) {
      if (Array.isArray(obj)) return obj[Number(prop)];
      if (typeof obj === "string") return obj[Number(prop)];
    }

    if (typeof obj === "object") {
      return (obj as Record<string, unknown>)[prop as string];
    }

    return undefined;
  }

  private evalArrayExpression(node: ASTNode): unknown[] {
    return node.elements.map((el: ASTNode) => {
      if (!el) return undefined;
      if (el.type === "SpreadElement") {
        const arr = this.evaluateNode(el.argument) as unknown[];
        return Array.isArray(arr) ? arr : [arr];
      }
      return this.evaluateNode(el);
    }).flat();
  }

  private evalObjectExpression(node: ASTNode): Record<string, unknown> {
    const obj: Record<string, unknown> = {};
    for (const prop of node.properties) {
      if (prop.type === "SpreadElement") {
        const spread = this.evaluateNode(prop.argument) as Record<
          string,
          unknown
        >;
        if (spread && typeof spread === "object") {
          Object.assign(obj, spread);
        }
      } else {
        const key = prop.computed
          ? (this.evaluateNode(prop.key) as string)
          : prop.key.name ?? prop.key.value;
        obj[key] = this.evaluateNode(prop.value);
      }
    }
    return obj;
  }

  private evalArrowFunction(node: ASTNode): InterpreterFunction {
    return {
      __type: "function",
      name: "",
      params: node.params.map((p: ASTNode) => this.getParamName(p)),
      body: node.body,
      closureScope: this.currentScope(),
      isAsync: !!node.async,
    };
  }

  private evalFunctionExpression(node: ASTNode): InterpreterFunction {
    return {
      __type: "function",
      name: node.id?.name ?? "",
      params: node.params.map((p: ASTNode) => this.getParamName(p)),
      body: node.body,
      closureScope: this.currentScope(),
      isAsync: !!node.async,
    };
  }

  private evalConditionalExpression(node: ASTNode): unknown {
    return this.evaluateNode(node.test)
      ? this.evaluateNode(node.consequent)
      : this.evaluateNode(node.alternate);
  }

  private evalTemplateLiteral(node: ASTNode): string {
    let result = "";
    for (let i = 0; i < node.quasis.length; i++) {
      result += node.quasis[i].value.cooked ?? node.quasis[i].value.raw;
      if (i < node.expressions.length) {
        const val = this.evaluateNode(node.expressions[i]);
        result += val === undefined ? "" : String(val);
      }
    }
    return result;
  }

  private evalSequenceExpression(node: ASTNode): unknown {
    let result: unknown;
    for (const expr of node.expressions) {
      result = this.evaluateNode(expr);
    }
    return result;
  }

  /* ---------------------------------------------------------------- */
  /*  Scope helpers                                                    */
  /* ---------------------------------------------------------------- */

  private currentScope(): Scope {
    if (this.callStack.length === 0) return this.globalScope;
    return this.callStack[this.callStack.length - 1].scope;
  }

  private pushScopeFrame(scope: Scope) {
    const current = this.callStack[this.callStack.length - 1];
    if (current) {
      current.scope = scope;
    }
  }

  private popScopeFrame() {
    const current = this.callStack[this.callStack.length - 1];
    if (current && current.scope.parent) {
      current.scope = current.scope.parent;
    }
  }
}
