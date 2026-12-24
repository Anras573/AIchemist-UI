import type { McpSdkServerConfigWithInstance, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { Database } from "better-sqlite3";
import type { AgentInfo, FileChange, ProjectConfig } from "../../src/types/index";

import * as crypto from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { createPatch } from "diff";
import Anthropic from "@anthropic-ai/sdk";

import { parseAgentMarkdown } from "./agent-file";
import { createApprovalMcpServer } from "./mcp-tools";
import { TurnEmitter } from "./turn-emitter";
import {
  loadManagedMcpServers,
  toClaudeMcpServers,
} from "../mcp";
import { buildSkillsContext } from "./skills";
import { canvasMcpServersForSession, buildCanvasSystemPromptAddendum } from "../canvas/mcp-endpoint";
import { getAnthropicConfig, resolveClaudePath } from "../config";
import { requestApproval, requiresApproval } from "./approval";
import type { ToolCategory } from "./approval";
import { classifyNativeTool, TOOL_DENIED_MESSAGE, TOOL_DENIED_UNATTENDED_MESSAGE } from "./tool-gate";
import { isBinaryBuffer } from "./tool-impls";
import { saveToolCall, updateToolCallStatus, getDisabledMcpServers } from "../sessions";
import { providerSessionStore } from "./provider-session-store";
import type { AgentProvider, AgentProviderParams } from "./provider";

// ── Native tool category map ───────────────────────────────────────────────────

/** Maps Claude Code native tool names onto their approval categories. */
const CLAUDE_TOOL_RULES = {
  filesystem: ["Write", "Edit", "MultiEdit", "NotebookEditCell"],
  shell: ["Bash"],
  web: ["WebFetch", "WebSearch"],
} as const;

/** Maps a Claude Code native tool name to its approval category.
 *  Returns null for read-only or unknown tools that never require approval. */
function getNativeToolCategory(toolName: string): ToolCategory | null {
  return classifyNativeTool(toolName, CLAUDE_TOOL_RULES);
}

/** Maps a Claude Code native tool name to a ToolCategory for DB storage. */
function nativeToolCategory(name: string): ToolCategory {
  return classifyNativeTool(name, CLAUDE_TOOL_RULES) ?? "filesystem";
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function resolveModel(requestedModel: string): string {
  const {
    default_sonnet_model,
    default_haiku_model,
    default_opus_model,
  } = getAnthropicConfig();

  if (default_sonnet_model && requestedModel.includes("sonnet")) {
    return default_sonnet_model;
  }
  if (default_haiku_model && requestedModel.includes("haiku")) {
    return default_haiku_model;
  }
  if (default_opus_model && requestedModel.includes("opus")) {
    return default_opus_model;
  }
  return requestedModel;
}

/** Extract plain text from a tool_result content block (string or array). */
function extractToolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c: unknown) => {
        if (typeof c === "string") return c;
        const block = c as { type?: string; text?: string };
        return block.text ?? "";
      })
      .join("\n");
  }
  return String(content ?? "");
}

/**
 * Files larger than this are skipped for diffing (see readFileForDiff/buildFileChange
 * below). Reading + diffing a multi-MB file synchronously would block the main
 * process's single event loop, stalling IPC for every other session in the app.
 */
const MAX_DIFF_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Reads a file's content for before/after diff capture, asynchronously so the
 * main process event loop is never blocked. Stats the file first and skips
 * the read entirely (returning `tooLarge: true`) when it exceeds
 * MAX_DIFF_FILE_BYTES, rather than loading a huge buffer just to diff it.
 * A missing/unreadable file resolves to `{ buffer: null, tooLarge: false }`
 * (treated as "new file" / "deleted file" by the caller).
 */
async function readFileForDiff(filePath: string): Promise<{ buffer: Buffer | null; tooLarge: boolean }> {
  try {
    const stat = await fs.promises.stat(filePath);
    if (stat.size > MAX_DIFF_FILE_BYTES) {
      return { buffer: null, tooLarge: true };
    }
    const buffer = await fs.promises.readFile(filePath);
    return { buffer, tooLarge: false };
  } catch {
    return { buffer: null, tooLarge: false };
  }
}

/**
 * Builds the FileChange event for a native write/edit tool call from its
 * captured before/after buffers. Pure (no I/O) so it's unit-testable in
 * isolation from the SDK message loop.
 */
export function buildFileChange(params: {
  filePath: string;
  relPath: string;
  before: Buffer | null;
  beforeTooLarge: boolean;
  after: Buffer | null;
  afterTooLarge: boolean;
}): FileChange {
  const { filePath, relPath, before, beforeTooLarge, after, afterTooLarge } = params;

  if (beforeTooLarge || afterTooLarge) {
    return { path: filePath, relativePath: relPath, diff: "", operation: "write", tooLarge: true };
  }

  const isBinary = (before !== null && isBinaryBuffer(before)) || (after !== null && isBinaryBuffer(after));
  if (isBinary) {
    return { path: filePath, relativePath: relPath, diff: "", operation: "write", isBinary: true };
  }

  const beforeText = before ? before.toString("utf8") : "";
  const afterText = after ? after.toString("utf8") : "";
  const diff = createPatch(relPath, beforeText, afterText, "", "");
  return { path: filePath, relativePath: relPath, diff, operation: "write" };
}

// ── Main export ────────────────────────────────────────────────────────────────

type AgentEntry = { name: string; description: string; model?: string; path?: string; editable?: boolean };

/**
 * Lazy cache: plugin short name (before "@") → full plugin key.
 * Used to annotate SDK agents whose names use the "pluginName:agentName" format.
 */
let pluginKeyCache: Map<string, string> | null = null;

function getPluginKeyMap(): Map<string, string> {
  if (pluginKeyCache !== null) return pluginKeyCache;
  pluginKeyCache = new Map();

  const pluginsFile = path.join(os.homedir(), ".claude", "plugins", "installed_plugins.json");
  try {
    const data = JSON.parse(fs.readFileSync(pluginsFile, "utf-8")) as {
      plugins: Record<string, unknown>;
    };
    for (const fullKey of Object.keys(data.plugins)) {
      // Keys are like "my-plugin@marketplace" — map shortName → fullKey
      const shortName = fullKey.includes("@") ? fullKey.slice(0, fullKey.lastIndexOf("@")) : fullKey;
      if (!pluginKeyCache.has(shortName)) {
        pluginKeyCache.set(shortName, fullKey);
      }
    }
  } catch {
    // no plugins file — leave cache empty
  }

  return pluginKeyCache;
}

/**
 * Parses a Claude agent markdown file's YAML frontmatter.
 * Returns null if the file does not have a valid `name` field.
 * Exported for testing.
 */
export function parseAgentFrontmatter(content: string): AgentEntry | null {
  const parsed = parseAgentMarkdown(content);
  if (!parsed?.name) return null;
  return {
    name: parsed.name,
    description: parsed.description,
    ...(parsed.model ? { model: parsed.model } : {}),
  };
}

/** Scans ~/.claude/agents/ and returns parsed agent entries. */
function scanLocalAgents(): AgentEntry[] {
  const agentsDir = path.join(os.homedir(), ".claude", "agents");
  try {
    return fs
      .readdirSync(agentsDir, { withFileTypes: true })
      .filter((e) => !e.isDirectory() && e.name.endsWith(".md"))
      .flatMap((file) => {
        try {
          const filePath = path.join(agentsDir, file.name);
          const content = fs.readFileSync(filePath, "utf8");
          const agent = parseAgentFrontmatter(content);
          return agent ? [{ ...agent, path: filePath, editable: true, source: "global" as const }] : [];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

/**
 * Reads a Claude agent file and returns its system prompt body and optional
 * model override. Returns null if the file does not exist or cannot be parsed.
 *
 * The SDK's `agent` option in `query()` does NOT load a named agent persona —
 * it is unrelated to ~/.claude/agents/*.md files. We must inject the body of
 * the agent file as `systemPrompt` ourselves.
 */
export function readAgentFileSystemPrompt(
  agentName: string
): { body: string; model?: string } | null {
  const filePath = path.join(os.homedir(), ".claude", "agents", `${agentName}.md`);
  try {
    const content = fs.readFileSync(filePath, "utf8");
    const parsed = parseAgentMarkdown(content);
    if (!parsed) return { body: content.trim() };
    return { body: parsed.body, ...(parsed.model ? { model: parsed.model } : {}) };
  } catch {
    return null;
  }
}

/**
 * Returns available Claude sub-agents by merging:
 * 1. Built-in agents reported by the SDK via `supportedAgents()`
 * 2. User-defined agents found in `~/.claude/agents/*.md`
 *
 * SDK agents take priority for display metadata (description, model), but
 * if a local file exists for an SDK agent, it is marked editable so users
 * can edit or delete it. SDK-only agents (no local file) are read-only.
 */
export async function getClaudeAgents(
  projectPath: string
): Promise<AgentEntry[]> {
  // 1. Built-in agents from the SDK
  let sdkAgents: AgentEntry[] = [];
  try {
    const { query } = await import("@anthropic-ai/claude-agent-sdk");
    const claudePath = resolveClaudePath();
    const q = query({
      prompt: "",
      options: {
        cwd: projectPath,
        settingSources: ["local", "user", "project"],
        ...(claudePath ? { pathToClaudeCodeExecutable: claudePath } : {}),
      },
    });
    try {
      sdkAgents = (await q.supportedAgents()).map((a) => {
        // SDK encodes plugin agents as "pluginShortName:agentName"
        const colonIdx = a.name.indexOf(":");
        if (colonIdx !== -1) {
          const shortName = a.name.slice(0, colonIdx);
          const pluginKey = getPluginKeyMap().get(shortName) ?? shortName;
          return { ...a, editable: false, source: "plugin" as const, plugin: pluginKey };
        }
        return { ...a, editable: false, source: "sdk" as const };
      });
    } finally {
      await q.return(undefined);
    }
  } catch {
    // SDK unavailable or query failed — continue with filesystem agents only
  }

  // 2. User-defined agents from ~/.claude/agents/
  const localAgents = scanLocalAgents();
  const localFileMap = new Map(localAgents.map((a) => [a.name, a]));

  // 3. Merge: SDK metadata takes priority, but local files determine editability.
  //    If the SDK reports an agent that also has a local file, mark it editable.
  const sdkNames = new Set(sdkAgents.map((a) => a.name));
  const mergedSdkAgents = sdkAgents.map((a) => {
    const local = localFileMap.get(a.name);
    return local ? { ...a, path: local.path, editable: true } : a;
  });

  return [
    ...mergedSdkAgents,
    ...localAgents.filter((a) => !sdkNames.has(a.name)),
  ];
}

export async function runClaudeAgentTurn(params: {
  db: Database;
  sessionId: string;
  messageId: string;
  sdkSessionId: string | null;
  prompt: string;
  projectPath: string;
  projectConfig: ProjectConfig;
  webContents: Electron.WebContents;
  agent?: string;
  skills?: string[];
  noTools?: boolean;
  nonInteractive?: boolean;
}): Promise<string> {
  const { db, sessionId, messageId, sdkSessionId, prompt, projectPath, projectConfig, webContents, agent, skills, noTools, nonInteractive } =
    params;

  const emitter = new TurnEmitter(webContents, sessionId);

  // 1. Create the in-process MCP server (approval-gated custom tools).
  //    Skipped when noTools is true (text-only generation turns).
  const mcpServer: McpSdkServerConfigWithInstance | null = noTools
    ? null
    : await createApprovalMcpServer({ db, sessionId, messageId, projectPath, projectConfig, emitter, nonInteractive });

  // 2. Resolve model — agent file can override the project model
  let effectiveModel = resolveModel(projectConfig.model);

  // 3. Dynamic import — SDK is ESM-only, bundle is CJS
  const { query } = await import("@anthropic-ai/claude-agent-sdk");

  // 4. Resolve claude CLI path (Electron doesn't inherit shell PATH on macOS)
  const claudePath = resolveClaudePath();

  // Appended to every system prompt so Claude uses our ask_user MCP tool
  // instead of the native AskUserQuestion CLI tool (which requires a terminal TUI
  // and cannot be intercepted in this Electron environment).
  const askUserInstruction =
    "\n\nWhen you want to use the AskUserQuestion tool, use the `ask_user` MCP tool instead — " +
    "it provides the same functionality and works correctly in this environment.";

  // 5. Determine system prompt:
  //    - Named agent selected → read its .md file body as system prompt.
  //      The SDK's `agent` option does NOT load user-defined agent files;
  //      we must inject the file body as systemPrompt ourselves.
  //    - No agent → use the default assistant prompt.
  //    In both cases, active skills context is appended.
  const skillsContext = buildSkillsContext(skills ?? [], projectPath);
  const canvasContext = buildCanvasSystemPromptAddendum(db, sessionId);
  let systemPrompt: string;
  let sdkAgent: string | undefined;

  if (agent) {
    const agentFile = readAgentFileSystemPrompt(agent);
    if (agentFile) {
      // File-based agent: use its body as the system prompt
      systemPrompt = agentFile.body + skillsContext + canvasContext + askUserInstruction;
      if (agentFile.model) effectiveModel = resolveModel(agentFile.model);
    } else {
      // SDK built-in agent (no local file): delegate to the SDK
      sdkAgent = agent;
      systemPrompt =
        "You are a helpful AI assistant with access to the user's project files and tools. " +
        "Be concise and precise. When using tools, explain what you're doing before calling them." +
        skillsContext + canvasContext + askUserInstruction;
    }
  } else {
    systemPrompt =
      "You are a helpful AI assistant with access to the user's project files and tools. " +
      "Be concise and precise. When using tools, explain what you're doing before calling them." +
      skillsContext + canvasContext + askUserInstruction;
  }

  // 6. Stream the query generator
  const queryStream: AsyncGenerator<SDKMessage, void> = query({
    prompt,
    options: {
      resume: sdkSessionId ?? undefined,
      model: effectiveModel,
      cwd: projectPath,
      // When noTools is true (text-only generation): pass empty mcpServers and
      // restrict built-in tools to none so the model cannot perform side-effects.
      // ⚠️  SDK naming trap:
      //   allowedTools = "auto-approve these without a permission prompt" (does NOT restrict availability)
      //   tools        = "restrict to ONLY these built-in tools" (also blocks our MCP tools — use for noTools)
      ...(noTools
        ? {
            mcpServers: {},
            tools: [],
          }
        : {
            // Spread managed servers FIRST, then aichemist-tools — guarantees the
            // built-in approval-gated tools cannot be displaced by a managed entry
            // (loadManagedMcpServers also strips that name defensively).
            // Per-session disabled set is applied at load time so the next turn
            // simply omits the user-disabled servers — Claude takes mcpServers
            // fresh per query() call, no cache invalidation needed.
            mcpServers: {
              ...toClaudeMcpServers({
                ...loadManagedMcpServers({ excludeNames: new Set(getDisabledMcpServers(db, sessionId)) }),
                // Attached canvases' loopback MCP entries (#223) — only present
                // once the endpoint has started and only for canvases actually
                // attached to this session.
                ...canvasMcpServersForSession(db, sessionId),
              }),
              // mcpServer is non-null here (only null when noTools is true)
              "aichemist-tools": mcpServer!,
            },
            // We use allowedTools to suppress interactive prompts for safe native
            // tools (Read, Glob, etc.) while letting the model access all MCP tools.
            // File changes from native Write/Edit are tracked via the tool_use intercept.
            allowedTools: ["Read", "Glob", "LS", "Skill", "Agent"],
            // ── Pre-tool hook: approval gate for native Claude Code tools ──────
            // MCP tools handle approval inside mcp-tools.ts. This hook covers
            // native SDK tools that bypass the MCP server (Write, Edit, Bash, etc.).
            hooks: {
              PreToolUse: [
                {
                  hooks: [
                    async (input: unknown) => {
                      const { tool_name, tool_input } = input as { tool_name: string; tool_input: unknown };
                      // MCP tools use their own approval gate — skip
                      if (tool_name.startsWith("mcp__")) {
                        return { decision: "approve" as const };
                      }
                      const category = getNativeToolCategory(tool_name);
                      if (!category) return { decision: "approve" as const };
                      if (!requiresApproval(sessionId, projectConfig, category, tool_name, tool_input)) {
                        return { decision: "approve" as const };
                      }
                      const approved = await requestApproval(webContents, sessionId, tool_name, tool_input, { nonInteractive });
                      return approved
                        ? { decision: "approve" as const }
                        : {
                            decision: "block" as const,
                            // Reuse the shared constants so denial wording stays
                            // consistent with runGatedTool across providers.
                            reason: nonInteractive ? TOOL_DENIED_UNATTENDED_MESSAGE : TOOL_DENIED_MESSAGE,
                          };
                    },
                  ],
                },
              ],
            },
          }),
      settingSources: ["local", "user", "project"],
      permissionMode: "acceptEdits",
      includePartialMessages: true,
      systemPrompt,
      ...(claudePath ? { pathToClaudeCodeExecutable: claudePath } : {}),
      ...(sdkAgent ? { agent: sdkAgent } : {}),
    },
  });

  let resultSessionId: string | null = null;
  // Cumulative SDK-estimated cost from the latest result message (see
  // reportedClaudeTurnCost); null when no result arrived or its pricing basis
  // was unknown.
  let resultCostTotalUSD: number | null = null;
  let resultCostBasisUnknown = false;
  let fullText = "";

  // Map tool_use_id → tool_name so we can label results
  const toolUseIdToName = new Map<string, string>();
  // Map tool_use_id → DB toolCallId for native tools (so we can update status on result)
  const toolUseIdToDbId = new Map<string, string>();
  // Map tool_use_id → { filePath, beforeContent } for native Write/Edit tracking
  const pendingFileChanges = new Map<string, { filePath: string; before: Buffer | null; tooLarge: boolean }>();

  // Accumulated token usage for this turn (emitted after message_delta)
  let turnInputTokens = 0;
  let turnOutputTokens = 0;
  let turnCacheReadTokens = 0;
  let turnCacheCreationTokens = 0;

  try {
    for await (const msg of queryStream) {
      if (msg.type === "stream_event") {
        // Extract streaming text deltas from the raw Anthropic stream event
        const event = msg.event as unknown as Record<string, unknown>;
        if (event["type"] === "content_block_delta") {
          const delta = event["delta"] as Record<string, unknown> | undefined;
          if (delta?.["type"] === "text_delta") {
            const text = delta["text"];
            if (typeof text === "string" && text.length > 0) {
              fullText += text;
              emitter.delta(text);
            }
          }
        } else if (event["type"] === "message_start" && msg.parent_tool_use_id === null) {
          // input_tokens in message_start includes the full conversation context.
          // Guarded to the top-level agent (parent_tool_use_id === null) — a
          // subagent (Task tool) turn emits its own message_start/message_delta
          // stream_events through this same loop, tagged with a non-null
          // parent_tool_use_id. Without this guard, a subagent's usage would
          // clobber turnInputTokens/turnOutputTokens/etc. depending on event
          // ordering, corrupting the parent turn's recorded usage rather than
          // just omitting the subagent's. Matches the SDK's own result.usage
          // field semantics, which likewise excludes subagent tokens.
          const msgUsage = ((event["message"] as Record<string, unknown>)?.["usage"]) as Record<string, number> | undefined;
          turnInputTokens = msgUsage?.["input_tokens"] ?? 0;
          turnCacheReadTokens = msgUsage?.["cache_read_input_tokens"] ?? 0;
          turnCacheCreationTokens = msgUsage?.["cache_creation_input_tokens"] ?? 0;
        } else if (event["type"] === "message_delta" && msg.parent_tool_use_id === null) {
          const deltaUsage = (event["usage"]) as { output_tokens?: number } | undefined;
          turnOutputTokens = deltaUsage?.["output_tokens"] ?? 0;
          emitter.usage({
            input_tokens: turnInputTokens,
            output_tokens: turnOutputTokens,
            cache_read_input_tokens: turnCacheReadTokens,
            cache_creation_input_tokens: turnCacheCreationTokens,
          });
        }
      } else if (msg.type === "assistant") {
        // Completed assistant turn — emit tool_use blocks for native SDK tools.
        // MCP tools (mcp__aichemist-tools__*) handle their own SESSION_TOOL_CALL
        // in mcp-tools.ts, so we skip the push event here to avoid duplicates.
        const content = (msg.message as { content: unknown[] }).content;
        for (const block of content) {
          const b = block as { type: string; id?: string; name?: string; input?: unknown };
          if (b.type === "tool_use" && b.name) {
            const isMcp = b.name.startsWith("mcp__");
            // Strip "mcp__aichemist-tools__" prefix for display / tracing
            const displayName = isMcp
              ? b.name.replace(/^mcp__[^_]+__/, "")
              : b.name;
            if (b.id) {
              toolUseIdToName.set(b.id, displayName);

              // Capture before-content for native file write/edit tools
              const FILE_WRITE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEditCell"]);
              if (!isMcp && FILE_WRITE_TOOLS.has(b.name) && b.id) {
                const inp = b.input as Record<string, unknown> | undefined;
                const filePath = (inp?.["file_path"] ?? inp?.["notebook_path"]) as string | undefined;
                if (filePath) {
                  const { buffer: before, tooLarge } = await readFileForDiff(filePath);
                  pendingFileChanges.set(b.id, { filePath, before, tooLarge });
                }
              }
            }
            // MCP tools emit SESSION_TOOL_CALL themselves; for native tools emit + persist
            if (!isMcp) {
              const toolCallId = crypto.randomUUID();
              if (b.id) toolUseIdToDbId.set(b.id, toolCallId);
              emitter.toolCall(toolCallId, displayName, b.input ?? {});
              saveToolCall(db, {
                id: toolCallId,
                messageId,
                name: displayName,
                args: (b.input ?? {}) as Record<string, unknown>,
                status: "approved",
                category: nativeToolCategory(b.name),
              });
            }
          }
        }
      } else if (msg.type === "user") {
        // Tool results from built-in Claude Code tools (Bash, Read, etc.)
        const content = (msg as { message?: { content?: unknown[] } }).message?.content ?? [];
        for (const block of content) {
          const b = block as { type: string; tool_use_id?: string; content?: unknown };
          if (b.type === "tool_result" && b.tool_use_id) {
            // Only native tools are persisted in toolUseIdToDbId. MCP tools
            // (mcp__aichemist-tools__*, managed servers) emit and persist
            // their own results via runGatedTool — emitting here again would
            // duplicate SESSION_TOOL_RESULT (e.g. doubled terminal output).
            const dbId = toolUseIdToDbId.get(b.tool_use_id);
            if (!dbId) continue;

            const toolName = toolUseIdToName.get(b.tool_use_id) ?? "unknown";
            const output = extractToolResultText(b.content);
            emitter.toolResult(toolName, output);
            updateToolCallStatus(db, dbId, "complete", output);

            // Emit file change event for native write/edit tools
            const pending = pendingFileChanges.get(b.tool_use_id);
            if (pending) {
              pendingFileChanges.delete(b.tool_use_id);
              // Only emit if the write succeeded (output doesn't start with error indicators)
              const lowerOutput = output.toLowerCase();
              if (!lowerOutput.startsWith("error") && !lowerOutput.includes("permission denied")) {
                const relPath = path.relative(projectPath, pending.filePath) || path.basename(pending.filePath);
                const { buffer: afterBuf, tooLarge: afterTooLarge } = await readFileForDiff(pending.filePath);

                emitter.fileChange(buildFileChange({
                  filePath: pending.filePath,
                  relPath,
                  before: pending.before,
                  beforeTooLarge: pending.tooLarge,
                  after: afterBuf,
                  afterTooLarge,
                }));
              }
            }
          }
        }
      } else if (msg.type === "result") {
        resultSessionId = msg.session_id;
        if (typeof msg.total_cost_usd === "number" && Number.isFinite(msg.total_cost_usd)) {
          resultCostTotalUSD = msg.total_cost_usd;
        }
        resultCostBasisUnknown = Object.values(msg.modelUsage ?? {}).some((m) => m.costBasis === "unknown");
      } else if (msg.type === "system") {
        const sysMsg = msg as { type: "system"; subtype: string; [key: string]: unknown };
        if (sysMsg.subtype === "compact_boundary") {
          const meta = sysMsg["compact_metadata"] as { trigger: "auto" | "manual"; pre_tokens: number } | undefined;
          emitter.compaction({
            id: (sysMsg["uuid"] as string | undefined) ?? `${sessionId}-${Date.now()}`,
            trigger: meta?.trigger ?? "auto",
            pre_tokens: meta?.pre_tokens ?? 0,
            timestamp: new Date().toISOString(),
          });
        }
      }
    }
  } finally {
    // Flush any buffered streaming text now — the turn is over, so nothing
    // should be left waiting on the coalescing timer past this point.
    emitter.flush();
  }

  // 5. Report the SDK's own cost for this turn, then persist the SDK session id
  //    (if it changed or was assigned for the first time) and the new cost
  //    baseline.
  const prior = providerSessionStore.get(db, sessionId, "claude");
  if (resultCostTotalUSD !== null) {
    const turnCostUSD = reportedClaudeTurnCost({
      resumedFrom: sdkSessionId,
      resultSessionId,
      totalUSD: resultCostTotalUSD,
      priorTotalUSD: prior?.costTotalUSD ?? null,
    });
    if (turnCostUSD !== null && !resultCostBasisUnknown) emitter.reportedUsage({ cost_usd: turnCostUSD });
  }
  const nextSdkSessionId = resultSessionId ?? sdkSessionId;
  const nextCostTotalUSD = resultCostTotalUSD ?? prior?.costTotalUSD ?? null;
  if (
    nextSdkSessionId &&
    (nextSdkSessionId !== sdkSessionId || nextCostTotalUSD !== (prior?.costTotalUSD ?? null))
  ) {
    providerSessionStore.set(db, sessionId, "claude", {
      sdkSessionId: nextSdkSessionId,
      costTotalUSD: nextCostTotalUSD,
    });
  }

  return fullText;
}

/**
 * This turn's cost from the Agent SDK's `result.total_cost_usd`, or `null` when
 * it can't be isolated. The SDK figure is CUMULATIVE for the SDK session (a
 * resumed session continues from its transcript's saved total), and it
 * includes subagent calls — unlike our token-based ledger usage. So:
 * - fresh SDK session (no resume, or the resume produced a different session
 *   id) → the total IS this turn's cost;
 * - resumed with a known baseline → the difference (a total below the
 *   baseline means the SDK reset its running total, so the total is this
 *   turn's cost);
 * - resumed with no baseline (first turn after this shipped) → unknown; the
 *   turn falls back to the price-table estimate and this result becomes the
 *   baseline for next time.
 */
export function reportedClaudeTurnCost(params: {
  resumedFrom: string | null;
  resultSessionId: string | null;
  totalUSD: number;
  priorTotalUSD: number | null;
}): number | null {
  const { resumedFrom, resultSessionId, totalUSD, priorTotalUSD } = params;
  const fresh = !resumedFrom || (resultSessionId !== null && resultSessionId !== resumedFrom);
  if (fresh) return totalUSD;
  if (priorTotalUSD === null) return null;
  return totalUSD >= priorTotalUSD ? totalUSD - priorTotalUSD : totalUSD;
}

// ── AgentProvider implementation ──────────────────────────────────────────────

const CLI_MODELS_TIMEOUT_MS = 15_000;

/**
 * List models through the Claude CLI, for users signed in there without an API
 * key (the REST models endpoint needs one). The prompt stream never yields, so
 * this starts the CLI but sends no message.
 */
async function getClaudeModelsFromCli(): Promise<Array<{ id: string; name: string }>> {
  const { query } = await import("@anthropic-ai/claude-agent-sdk");
  const claudePath = resolveClaudePath();
  const abortController = new AbortController();
  const aborted = new Promise<void>((resolve) =>
    abortController.signal.addEventListener("abort", () => resolve(), { once: true })
  );
  const timer = setTimeout(() => abortController.abort(), CLI_MODELS_TIMEOUT_MS);
  try {
    const q = query({
      prompt: (async function* (): AsyncGenerator<never, void> {
        await aborted;
      })(),
      options: {
        abortController,
        settingSources: [],
        ...(claudePath ? { pathToClaudeCodeExecutable: claudePath } : {}),
      },
    });
    const models = await Promise.race([
      q.supportedModels(),
      aborted.then(() => {
        throw new Error("Timed out listing models from the Claude CLI");
      }),
    ]);
    // Aliases ("default", "opus") resolve to concrete ids; use those so a
    // session keeps its model and the name-based overrides still match. Skip
    // "default" itself — it duplicates another row under a vaguer name.
    const byId = new Map<string, string>();
    for (const m of models) {
      if (m.value === "default") continue;
      const id = m.resolvedModel ?? m.value;
      if (!byId.has(id)) byId.set(id, `Claude ${m.displayName.replace(/^Claude /, "")}`);
    }
    return [...byId].map(([id, name]) => ({ id, name }));
  } finally {
    clearTimeout(timer);
    abortController.abort(); // ends the prompt stream and the CLI process
  }
}

/** Fetch available Claude models: from the Anthropic API with a key, else via the CLI login. */
export async function getClaudeModels(): Promise<Array<{ id: string; name: string }>> {
  const config = getAnthropicConfig();
  if (!config.api_key) {
    try {
      return await getClaudeModelsFromCli();
    } catch (error) {
      console.error("Failed to list Claude models via the CLI:", error);
      return [];
    }
  }

  const client = new Anthropic({
    apiKey: config.api_key,
    baseURL: config.base_url || undefined,
  });

  try {
    const models = await client.models.list();
    // Filter to Claude models and map to { id, name } format
    return models.data
      .filter((m) => m.id.includes("claude"))
      .map((m) => ({
        id: m.id,
        name: m.id
          .replace(/^claude-/, "Claude ")
          .replace(/-/g, " ")
          .split(" ")
          .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
          .join(" "),
      }));
  } catch (error) {
    console.error("Failed to fetch Claude models:", error);
    return [];
  }
}

export const claudeProvider: AgentProvider = {
  async run(params: AgentProviderParams): Promise<string> {
    let sdkSessionId =
      providerSessionStore.get(params.db, params.sessionId, "claude")?.sdkSessionId ?? null;

    // Legacy fallback: sessions that last ran before the provider_state migration
    // carry their SDK id in the old sdk_session_id column. Read it once, backfill
    // provider_state, and clear the legacy column so the fallback is truly
    // one-time — otherwise a later invalidation (slice removed via set(…, null))
    // would resurrect the stale id from the still-populated column.
    if (!sdkSessionId) {
      const legacy = params.db
        .prepare("SELECT sdk_session_id FROM sessions WHERE id = ?")
        .get(params.sessionId) as { sdk_session_id: string | null } | undefined;
      if (legacy?.sdk_session_id) {
        sdkSessionId = legacy.sdk_session_id;
        providerSessionStore.set(params.db, params.sessionId, "claude", { sdkSessionId });
        params.db
          .prepare("UPDATE sessions SET sdk_session_id = NULL WHERE id = ?")
          .run(params.sessionId);
      }
    }

    return runClaudeAgentTurn({ ...params, sdkSessionId });
  },

  async listAgents(projectPath: string): Promise<AgentInfo[]> {
    return getClaudeAgents(projectPath);
  },

  async listModels(): Promise<Array<{ id: string; name: string }>> {
    return getClaudeModels();
  },
};
