/**
 * Tool Call Input Repair Pipeline
 * 
 * Thin middleware integrated into the tool executor.
 * Architecture: validate-then-repair (not preprocess-then-validate).
 * 
 * Zero overhead on valid inputs — repair budget only spent
 * at exact paths the schema actually disagreed at.
 */

import { z, ZodSchema, ZodIssue } from "zod";

// ──────────────────────────────────────────
// Types
// ──────────────────────────────────────────

export type RepairName =
  | "strip_nulls"
  | "json_parse"
  | "unwrap_object"
  | "wrap_array"
  | "autolink_unwrap";

export interface RepairResult {
  /** Whether any repair was applied */
  repaired: boolean;
  /** The (possibly repaired) input */
  output: unknown;
  /** Names of repairs that were applied, empty if input was valid */
  repairsApplied: RepairName[];
  /** Telemetry label, e.g. "tool_input_repaired:writeFile" */
  telemetry: string;
  /** The parsed data if validation succeeded, null otherwise */
  data: unknown | null;
  /** Validation error if unrecoverable */
  error: string | null;
}

export interface RepairMetrics {
  increment(label: string, tags?: Record<string, string>): void;
}

/** Schema hints: per-field expected Zod type name */
export type SchemaHints = Record<string, string>;

// ──────────────────────────────────────────
// Repair 1: Strip null values
// ──────────────────────────────────────────
export function repairStripNulls(obj: Record<string, unknown>): [Record<string, unknown>, boolean] {
  const nullKeys = Object.entries(obj)
    .filter(([, v]) => v === null)
    .map(([k]) => k);
  
  if (nullKeys.length === 0) return [obj, false];
  
  const repaired: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null) repaired[k] = v;
  }
  return [repaired, true];
}

// ──────────────────────────────────────────
// Repair 2: Parse stringified JSON arrays/objects
// ──────────────────────────────────────────
export function repairJsonParse(value: unknown): [unknown, boolean] {
  if (typeof value !== "string") return [value, false];
  const trimmed = value.trim();
  if (!trimmed.startsWith("[") && !trimmed.startsWith("{")) return [value, false];
  
  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed === "object" && parsed !== null) {
      return [parsed, true];
    }
  } catch {
    // Not valid JSON, leave as-is
  }
  return [value, false];
}

// ──────────────────────────────────────────
// Repair 3: Unwrap single-key object wrapping
// ──────────────────────────────────────────
export function repairUnwrapObject(
  value: unknown,
  expectedType: string | undefined
): [unknown, boolean] {
  if (!expectedType || expectedType === "object") return [value, false];
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return [value, false];
  }
  
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 1) {
    return [entries[0][1], true];
  }
  return [value, false];
}

// ──────────────────────────────────────────
// Repair 4: Wrap bare value as single-element array
// ──────────────────────────────────────────
export function repairWrapArray(
  value: unknown,
  expectedType: string | undefined
): [unknown, boolean] {
  if (expectedType !== "array") return [value, false];
  if (Array.isArray(value)) return [value, false];
  // Wrap strings, numbers, booleans — not objects
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return [[value], true];
  }
  return [value, false];
}

// ──────────────────────────────────────────
// Markdown autolink unwrap
// ──────────────────────────────────────────
const AUTOLINK_RE = /^\[(.+?)\]\(\1\)$/;
const URL_RE = /^https?:\/\//;

export function repairAutolink(value: unknown): [unknown, boolean] {
  if (typeof value !== "string") return [value, false];
  
  const match = value.match(AUTOLINK_RE);
  if (!match) return [value, false];
  
  const unwrapped = match[1];
  // Only unwrap if result is NOT a full URL
  if (URL_RE.test(unwrapped)) return [value, false];
  
  return [unwrapped, true];
}

// ──────────────────────────────────────────
// Recursive repair walker
// ──────────────────────────────────────────
export function applyRepairs(
  obj: unknown,
  hints: SchemaHints = {}
): [unknown, RepairName[]] {
  const repairsApplied: RepairName[] = [];

  if (typeof obj !== "object" || obj === null) {
    return [obj, repairsApplied];
  }

  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const [repaired, repairs] = applyRepairs(obj[i], hints);
      obj[i] = repaired;
      repairsApplied.push(...repairs);
    }
    return [obj, repairsApplied];
  }

  // obj is a plain object
  const record = obj as Record<string, unknown>;

  // Pass 1: strip nulls
  const [stripped, nullsApplied] = repairStripNulls(record);
  if (nullsApplied) {
    repairsApplied.push("strip_nulls");
    obj = stripped;
  }

  // Pass 2: per-field repairs (ORDER MATTERS)
  for (const key of Object.keys(record)) {
    let value = record[key];
    const expectedType = hints[key];

    // Repair 2: parse stringified JSON (MUST run before repair 4)
    const [parsed, jsonApplied] = repairJsonParse(value);
    if (jsonApplied) {
      repairsApplied.push("json_parse");
      record[key] = parsed;
      value = parsed;
    }

    // Repair 3: unwrap object wrapping
    const [unwrapped, unwrapApplied] = repairUnwrapObject(value, expectedType);
    if (unwrapApplied) {
      repairsApplied.push("unwrap_object");
      record[key] = unwrapped;
      value = unwrapped;
    }

    // Repair 4: wrap bare value as array (MUST run after repair 2)
    const [wrapped, wrapApplied] = repairWrapArray(value, expectedType);
    if (wrapApplied) {
      repairsApplied.push("wrap_array");
      record[key] = wrapped;
      value = wrapped;
    }

    // Autolink unwrap for string fields
    const [autolinked, autolinkApplied] = repairAutolink(value);
    if (autolinkApplied) {
      repairsApplied.push("autolink_unwrap");
      record[key] = autolinked;
    }

    // Recurse into nested objects
    if (typeof record[key] === "object" && record[key] !== null) {
      const [nested, nestedRepairs] = applyRepairs(record[key], hints);
      record[key] = nested;
      repairsApplied.push(...nestedRepairs);
    }
  }

  return [obj, repairsApplied];
}

// ──────────────────────────────────────────
// Extract type hints from a Zod schema
// ──────────────────────────────────────────
export function extractHints(schema: ZodSchema): SchemaHints {
  const hints: SchemaHints = {};
  
  try {
    // Try to get the shape from zod object schemas
    const def = (schema as any)._def;
    if (def?.shape) {
      for (const [key, fieldSchema] of Object.entries(def.shape)) {
        hints[key] = getZodTypeName(fieldSchema as ZodSchema);
      }
    }
  } catch {
    // Schema introspection failed, hints will be empty
  }
  
  return hints;
}

function getZodTypeName(schema: ZodSchema): string {
  try {
    const def = (schema as any)._def;
    const typeName = def?.typeName as string;
    
    // Map Zod internal type names to our hint names
    const typeMap: Record<string, string> = {
      ZodString: "string",
      ZodNumber: "number",
      ZodBoolean: "boolean",
      ZodArray: "array",
      ZodObject: "object",
      ZodNullable: getZodTypeName(def.innerType),
      ZodOptional: getZodTypeName(def.innerType),
      ZodEnum: "string",
      ZodUnion: "string", // conservative default
    };
    
    return typeMap[typeName] || "unknown";
  } catch {
    return "unknown";
  }
}

// ──────────────────────────────────────────
// Core integration: safeParse with repair fallback
// ──────────────────────────────────────────
export interface RepairOptions {
  toolName: string;
  schema?: ZodSchema;
  hints?: SchemaHints;
  metrics?: RepairMetrics;
  /** If true, don't apply autolink repair (for non-path fields) */
  skipAutolink?: boolean;
}

/**
 * The main entry point. Drop this in your tool executor:
 * 
 * ```
 * const result = safeParseWithRepair(rawArgs, {
 *   toolName: "writeFile",
 *   schema: writeFileSchema,
 *   metrics,
 * });
 * ```
 */
export function safeParseWithRepair<T = unknown>(
  rawArgs: unknown,
  options: RepairOptions
): RepairResult {
  const { toolName, schema, metrics } = options;
  const hints = options.hints || (schema ? extractHints(schema) : {});

  // Fast path: parse as-is. Valid inputs are never touched.
  if (schema) {
    const result = schema.safeParse(rawArgs);
    if (result.success) {
      return {
        repaired: false,
        output: rawArgs,
        repairsApplied: [],
        telemetry: `tool_input_valid:${toolName}`,
        data: result.data as T,
        error: null,
      };
    }
  }

  // Repair path: apply fixes based on schema hints
  const [repaired, repairsApplied] = applyRepairs(rawArgs, hints);

  // Retry validation
  if (schema) {
    const retry = schema.safeParse(repaired);
    if (retry.success) {
      metrics?.increment(`tool_input_repaired:${toolName}`);
      return {
        repaired: true,
        output: repaired,
        repairsApplied,
        telemetry: `tool_input_repaired:${toolName}`,
        data: retry.data as T,
        error: null,
      };
    }

    // Unrecoverable
    metrics?.increment(`tool_input_invalid:${toolName}`);
    return {
      repaired: true,
      output: repaired,
      repairsApplied,
      telemetry: `tool_input_invalid:${toolName}`,
      data: null,
      error: formatModelReadableError(retry.error),
    };
  }

  // No schema — just return repaired output
  return {
    repaired: repairsApplied.length > 0,
    output: repaired,
    repairsApplied,
    telemetry: repairsApplied.length > 0
      ? `tool_input_repaired:${toolName}`
      : `tool_input_valid:${toolName}`,
    data: repaired as T,
    error: null,
  };
}

// ──────────────────────────────────────────
// Model-readable error formatting
// ──────────────────────────────────────────
function formatModelReadableError(error: z.ZodError): string {
  const issues = error.issues.map(formatIssue).join("\n");
  return `The following input errors were detected. Please fix and retry:\n${issues}`;
}

function formatIssue(issue: ZodIssue): string {
  const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
  return `- ${path}: ${issue.message} (received: ${JSON.stringify(issue.code)})`;
}

// ──────────────────────────────────────────
// Semantic type helpers
// ──────────────────────────────────────────

/**
 * Semantic path string. Signals to the model that this value
 * is a filesystem path (for fopen), not a chat bubble link.
 */
export const pathString = () => z.string().describe("filesystem path");

/**
 * Semantic tool name string. Signals this is a tool/function name,
 * not free-form text.
 */
export const toolNameString = () => z.string().describe("tool or function name");

// ──────────────────────────────────────────
// ToolExecutor — ready-to-use wrapper
// ──────────────────────────────────────────

export interface ToolDefinition<TInput = unknown, TOutput = unknown> {
  name: string;
  schema: ZodSchema<TInput>;
  handler: (input: TInput) => Promise<TOutput> | TOutput;
  /** Relational invariant defaults */
  relationalDefaults?: RelationalDefaults;
  /** Extra schema hints if Zod introspection is insufficient */
  hints?: SchemaHints;
}

/**
 * Relational invariant handling: when fields are independently valid
 * but their combination violates a constraint, provide intelligent defaults.
 */
export interface RelationalDefaults {
  /**
   * If the model provides some but not all of these fields,
   * fill in the missing ones with the given defaults.
   * e.g., { offset: 0, limit: 2000 } for read_file.
   */
  [fieldName: string]: unknown;
}

export interface ToolExecutorOptions {
  metrics?: RepairMetrics;
  /** Log repair events to console */
  debug?: boolean;
}

export class ToolExecutor {
  private tools = new Map<string, ToolDefinition>();
  private metrics?: RepairMetrics;
  private debug: boolean;

  constructor(options: ToolExecutorOptions = {}) {
    this.metrics = options.metrics;
    this.debug = options.debug ?? false;
  }

  register(tool: ToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  async execute(toolName: string, rawArgs: unknown): Promise<unknown> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      return { error: `Unknown tool: ${toolName}` };
    }

    // === Repair pipeline ===
    const hints = { ...extractHints(tool.schema), ...tool.hints };
    
    // 1. Parse as-is (fast path)
    const parseResult = tool.schema.safeParse(rawArgs);
    
    if (parseResult.success) {
      let input = parseResult.data;
      
      // 1a. Apply relational invariant defaults
      input = this.applyRelationalDefaults(input, tool.relationalDefaults);
      
      return this.invoke(tool, input, null);
    }

    // 2. Apply shape repairs
    const [repaired, repairsApplied] = applyRepairs(rawArgs, hints);

    // 3. Retry validation
    const retry = tool.schema.safeParse(repaired);
    
    if (retry.success) {
      let input = retry.data;
      
      // 3a. Apply relational invariant defaults
      input = this.applyRelationalDefaults(input, tool.relationalDefaults);
      
      if (this.debug) {
        console.log(`[repair] ${toolName}: applied ${repairsApplied.join(", ")}`);
      }
      this.metrics?.increment(`tool_input_repaired:${toolName}`);
      
      return this.invoke(tool, input, repairsApplied);
    }

    // 4. Unrecoverable
    this.metrics?.increment(`tool_input_invalid:${toolName}`);
    
    return {
      error: formatModelReadableError(retry.error),
      _hint: "Please fix the errors above and retry the tool call.",
    };
  }

  private applyRelationalDefaults(
    input: Record<string, unknown>,
    defaults?: RelationalDefaults
  ): Record<string, unknown> {
    if (!defaults) return input;
    
    const result = { ...input };
    let applied = false;
    
    for (const [key, defaultValue] of Object.entries(defaults)) {
      if (result[key] === undefined) {
        result[key] = defaultValue;
        applied = true;
      }
    }
    
    if (applied) {
      // Attach a note (NOT an Error: prefix) so the model can self-correct
      const filledKeys = Object.keys(defaults).filter(k => input[k] === undefined);
      (result as any)._note = 
        `Note: ${filledKeys.join(", ")} not provided; defaulted. ` +
        `Retry with explicit values if incorrect.`;
    }
    
    return result;
  }

  private async invoke(
    tool: ToolDefinition,
    input: unknown,
    repairsApplied: RepairName[] | null
  ): Promise<unknown> {
    try {
      const output = await tool.handler(input);
      
      // Attach repair info to output if repairs were applied
      if (repairsApplied && repairsApplied.length > 0) {
        if (typeof output === "object" && output !== null) {
          (output as any)._repairs = repairsApplied;
        }
      }
      
      return output;
    } catch (err: any) {
      return { error: err.message || String(err) };
    }
  }
}

// ──────────────────────────────────────────
// Usage example
// ──────────────────────────────────────────
// 
// const executor = new ToolExecutor({ debug: true });
// 
// executor.register({
//   name: "writeFile",
//   schema: z.object({
//     filePath: pathString(),              // semantic hint
//     content: z.string(),
//   }),
//   handler: async (input) => {
//     // actual write logic
//     return { ok: true };
//   },
// });
// 
// executor.register({
//   name: "readFile",
//   schema: z.object({
//     absolutePath: pathString(),
//     offset: z.number().optional(),
//     limit: z.number().optional(),
//   }),
//   relationalDefaults: {
//     offset: 0,     // if model sends limit without offset
//     limit: 2000,   // if model sends offset without limit
//   },
//   handler: async (input) => {
//     // actual read logic
//     return { content: "..." };
//   },
// });
// 
// const result = await executor.execute("readFile", {
//   absolutePath: "/x/file.txt",
//   limit: 30,  // model forgot offset — executor auto-fills offset: 0
// });
