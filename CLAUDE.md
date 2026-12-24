# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Start dev environment (main process + renderer, hot-reload)
bun run dev

# Production build
bun run build

# Preview production build
bun run start

# Type-check both src/ and electron/
bun run typecheck

# Rebuild native modules (e.g. after Electron version bump)
bun run rebuild
```

There are automated tests — run `bun run test`. TypeScript strict mode is enabled with `noUnusedLocals` and `noUnusedParameters` — unused variables are compile errors. Package manager is **bun** (see `bun.lock`). Use `bun` instead of `npm`/`yarn`.

---

## Architecture

This is an **Electron** desktop application with a React + TypeScript renderer and a Node.js main process.

### Two-process model

| Layer | Location | Language | Entry point |
|---|---|---|---|
| Renderer (UI) | `src/` | TypeScript / React 19 | `src/main.tsx` → `src/App.tsx` |
| Main process (backend) | `electron/` | TypeScript / Node.js | `electron/main.ts` |

### IPC — Frontend ↔ Backend

- **Renderer → Main:** `window.electronAPI.<method>(args)` — a typed bridge defined in `electron/preload.ts` via `contextBridge.exposeInMainWorld`. Use the `ipc` wrapper in `src/lib/ipc.ts` rather than calling `window.electronAPI` directly.
- **Main → Renderer (push events):** `webContents.send(channel, payload)` — subscribed to via `window.electronAPI.on(channel, listener)` / `onSessionEvent()` in `src/lib/ipc.ts`.
- **IPC channel constants** live in `electron/ipc-channels.ts` — always use those instead of raw strings.
- **Typed contract:** `electron/ipc-contract.ts` defines `IpcContract` — a map from each request/response channel constant to `{ args: [...wire args]; result }`. It is the single source of truth: `handle()` (main) and the preload `invoke()` helper are both generic over it, and `ElectronAPI` result types derive from it via `Res<typeof CH.X>`. A handler or preload line whose args/result are *incompatible* with the channel's declared shape is a compile error. (TypeScript still allows a handler to widen a parameter — e.g. `Provider` → `string` — and stay assignable, so keep handler signatures exact to the contract for full drift protection.)
- **Adding a new IPC handler:** add the channel constant to `ipc-channels.ts`, add an `IpcContract` entry in `ipc-contract.ts`, add the handler to the relevant `electron/ipc/*-handlers.ts` module (the typed `handle()` checks its args/result against the contract), call the register function from `registerAllHandlers()` in `electron/main.ts` if you created a new module, add the `ElectronAPI` method + `invoke(CH.X, …)` line in `electron/preload.ts`, and add the wrapper to `src/lib/ipc.ts`. The compiler enforces that the preload line and handler match the contract.
- **Structured errors:** every `handle()` resolves to an `IpcEnvelope` — `{ ok: true, data }` or `{ ok: false, error: { code, message } }` (`electron/ipc/errors.ts`). The preload `invoke()` unwraps it: resolves with `data`, or throws an `IpcError` carrying a machine-readable `code` (`not_found` / `conflict` / `unauthorized` / `timeout` / `unavailable` / `invalid_input` / `internal`). `classifyError()` derives the code from a thrown error (explicit `IpcError` wins; otherwise heuristics over the message). Renderer code can `import { IpcError } from "@/lib/ipc"` and branch on `err.code`.
- **Input validation:** mutation channels (agent send, message save, file writes) get a zod schema in `electron/ipc/validators.ts`, keyed by channel; `handle()` runs it before the handler and rejects with `invalid_input` on failure. Add an entry there when introducing a new high-impact mutation channel.

### Electron main process modules (`electron/`)

| Module | Role |
|---|---|
| `main.ts` | App entry, creates `BrowserWindow`, calls `registerAllHandlers()` |
| `ipc/` | Domain-specific IPC handler modules (`*-handlers.ts`) — add new handlers here |
| `ipc/handle.ts` | Shared error-wrapping `handle()` wrapper around `ipcMain.handle()` |
| `preload.ts` | `contextBridge` — exposes typed `window.electronAPI` to the renderer |
| `ipc-channels.ts` | Shared IPC channel name constants |
| `config.ts` | Loads `~/.aichemist/.env` via `dotenv`; resolves API keys |
| `db.ts` | Opens `~/.aichemist/aichemist.db` via `better-sqlite3`; numbered migrations gated by `PRAGMA user_version` |
| `projects.ts` | CRUD for projects + per-project JSON config |
| `sessions.ts` | CRUD for sessions and messages; includes `updateSessionAgent()` |
| `dialog.ts` | Native folder picker via Electron's `dialog` module |
| `settings.ts` | App-level settings persisted as JSON |
| `agent/runner.ts` | Dispatches agent turns to the appropriate provider |
| `agent/claude.ts` | Claude agent runner (Anthropic); discovers agents via SDK `supportedAgents()` |
| `agent/copilot.ts` | Copilot agent runner (GitHub); discovers agents by scanning `.md` files on disk |
| `agent/mcp-tools.ts` | MCP tool approval gate + `ask_user` tool (Claude) |
| `agent/approval.ts` | Approval promise map — `requestApproval` / `resolveApproval` |
| `agent/question.ts` | Question promise map — `requestQuestion` / `resolveQuestion` |
| `updater.ts` | Wraps `electron-updater`'s `autoUpdater`; emits `UPDATE_STATUS` push events |

### Layout

`AppShell` uses a **vertical flex layout** (`flex-col`):
1. `TitleBar` — full-width macOS-style title bar (38px, draggable via `WebkitAppRegion: drag`, `data-drag-region="true"`). Left/right 70px spacers keep the centred app name clear of the native traffic-light buttons (`titleBarStyle: "hiddenInset"`).
2. A horizontal `flex-row` below containing `ProjectSidebar` + `main` area.

### Right-panel tabs

`CONTEXT_TABS` in `src/lib/contextTabs.ts` is the canonical tab list (id, icon, label, order); `ToolStrip` and the toggles in **Settings → Appearance → Panel tabs** (`PanelTabsSection`) both iterate it. A new tab needs an entry there plus its panel and header label in `ContextPanel`.

- Hidden tabs are app-wide, stored as a comma-separated list in the `AICHEMIST_HIDDEN_TABS` setting (hidden rather than visible, so new tabs default to on). `useHiddenTabsStore` holds the live value; its localStorage copy is only a cache to avoid a flash at startup.
- `WorkspaceView` computes the visible tabs (hidden setting + GitHub's has-remote check). If the open tab becomes unavailable it falls back to the first visible one, or closes the panel when none are left.
- **Agent-driven switches never reveal a hidden tab:** both `requestTabSwitch()` and `ContextPanel`'s `onAutoSwitch` go through `WorkspaceView`'s `handleAutoSwitch`, which drops the request. Route any new auto-switch through the same path.
- Hiding is display-only: it doesn't disable the underlying feature.

### Interactive terminal

`src/components/session/InteractiveTerminal.tsx` renders a real interactive shell using **xterm.js** (`@xterm/xterm` + `@xterm/addon-fit`) in the renderer and **node-pty** in the main process.

| IPC channel | Direction | Purpose |
|---|---|---|
| `TERMINAL_CREATE` | renderer → main | Spawn a PTY (respects `$SHELL`, cwd = project path). Returns a UUID. |
| `TERMINAL_INPUT` | renderer → main | Forward keystrokes to the PTY. |
| `TERMINAL_RESIZE` | renderer → main | Sync cols/rows after container resize. |
| `TERMINAL_CLOSE` | renderer → main | Kill the PTY. |
| `TERMINAL_OUTPUT` | main → renderer (push) | Stream PTY output to xterm. |

`node-pty` is a native module — it must be rebuilt after an Electron version bump. The `rebuild` script covers both it and `better-sqlite3`:
```bash
bun run rebuild   # electron-rebuild -f -w better-sqlite3 -w node-pty
```

**Testing xterm.js components:** jsdom has no canvas, so mock `@xterm/xterm` and `@xterm/addon-fit` using `vi.fn().mockImplementation(function() { ... })` (arrow functions are not constructors). Also stub `global.ResizeObserver` the same way.

### Timeline virtualization (issue #208)

`TimelinePanel.tsx` renders a session's message history through **`react-virtuoso`** instead of mounting every historical `MessageBubble` — a long-lived session (a `reuse`-strategy workflow, or a chat that's been going a while) would otherwise mount hundreds of fully-rendered Streamdown markdown components on every tab open / hydration.

- `Virtuoso` owns the scroll container directly (`data={timelineItems}`, `itemContent`) — it replaced the `Conversation`/`ConversationContent` (`use-stick-to-bottom`) wrapper those items previously rendered into. Only messages/compaction markers near the viewport are mounted; `computeItemKey` keys on the message/compaction id for stable identity across re-sorts.
- **Live, non-virtualized turn state** (in-flight tool calls, approvals, questions, the reasoning block, the streaming bubble, the queue-recovery card) renders through Virtuoso's `Footer` slot instead of being mapped inline. It's passed via the `context` prop, not component props — reassigning `components.Footer` itself on every render would make Virtuoso remount the whole list, so the `Footer` component reference stays stable and only its `context` value changes.
- **Auto-scroll:** `followOutput` handles the common case (new items appended to `data`). It does **not** observe the Footer, since that grows independently of `data` (e.g. streaming text) — a separate effect nudges the real scroller (captured via `scrollerRef`) to the bottom on every footer-driving state change, but only when `atBottomStateChange` last reported the user was already at the bottom. The list also remounts on `activeSessionId` change (`key={activeSessionId}`) so `initialTopMostItemIndex` re-applies and positions the last message at the bottom on session switch.
- **Testing:** jsdom has no layout engine, so `react-virtuoso` can't measure real item/viewport heights and would render an arbitrary (often near-empty) window. `TimelinePanel.test.tsx` mocks `react-virtuoso`'s `Virtuoso` to render every item directly (ignoring windowing) so content/ordering assertions keep testing real behavior rather than virtualization internals — follow the same pattern for any other view that adopts `react-virtuoso`.
- **Load-older pagination:** `startReached` (Virtuoso fires it when the user scrolls near index 0) is wired to `useLoadOlderMessages()` (`src/lib/hooks/useLoadOlderMessages.ts`), which fetches the next-older page via `ipc.getSession(sessionId, { limit, beforeMessageId })` and prepends it through the store's `prependMessages()` action — see "Session history hydration" below for the full paginated flow. Virtuoso needs `firstItemIndex` decremented by exactly the number of newly-prepended messages to anchor the viewport instead of jumping (the classic "Prepend Items" pattern) — `TimelinePanel` tracks it in a `firstItemIndex` state initialized to an arbitrary large constant (`FIRST_ITEM_INDEX_START`) and resets it on session switch alongside the other scroll-reset state. A per-session in-flight guard in the hook (a ref, not Zustand) drops overlapping fetches if `startReached` fires again before the previous page lands.

- **Hot streaming state lives in leaves (issue #291).** `streamingText` / `sessionThinking` / `sessionIsThinking` are *not* subscribed in `TimelinePanel` — `StreamingBubble` and `ReasoningBlock` select them themselves (and read them through `useThrottledValue` at ~10 Hz — not `useDeferredValue`, whose render restarts on every new value and can starve the visible stream under a fast delta rate), so a `SESSION_DELTA` flush re-renders only those leaves. Everything Virtuoso receives is stable (`useCallback` handlers/`itemContent`, `useMemo` `footerContext`, module-level `components`/`computeItemKey`) and `InputBar` is `memo`. Auto-scroll for footer growth is a `ResizeObserver` inside `TimelineFooter` (calls `onFooterResize` from the context; pins only when `isAtBottomRef.current`), not an effect keyed on the streaming text. Don't add a streaming-buffer subscription back to `TimelinePanel`; `TimelinePanel.test.tsx` asserts a delta doesn't re-render the list.

### Frontend data flow

1. User message → `useAgentTurn.sendMessage()` (hook in `src/lib/hooks/`)
2. Persists user message via `ipc.saveMessage()` → SQLite
3. Calls `ipc.agentSend({ sessionId, prompt })` → main process runs the agent turn
4. Main process streams events back: `SESSION_STATUS`, `SESSION_DELTA`, `SESSION_TOOL_CALL`, `SESSION_TOOL_RESULT`, `SESSION_APPROVAL_REQUIRED`, `SESSION_QUESTION_REQUIRED`, `SESSION_MESSAGE`
5. `useSessionEvents` hook (mounted once in `AppShell`) subscribes via `onSessionEvent()` and updates the Zustand session store
6. Approval-gated tools: main emits `SESSION_APPROVAL_REQUIRED`; UI shows approval dialog; renderer calls `ipc.approveToolCall()`
7. Interactive questions: main emits `SESSION_QUESTION_REQUIRED`; UI shows `QuestionCard`; renderer calls `ipc.answerQuestion()`

**Session history hydration (paginated — issue #208 follow-up):** `listSessions()` returns metadata only (`messages: []`). When `activeSessionId` changes, `useSessionHydration` (mounted in `App.tsx`) calls `ipc.getSession(sessionId, { limit: INITIAL_MESSAGE_PAGE_SIZE })` — the most recent 150 messages, not the full history — and calls `hydrateSession()` on the store. `mergeSessions()` deliberately preserves existing messages to avoid a race where a metadata refresh wipes hydrated history.

- **`getSession()` / `GET_SESSION`** (`electron/sessions.ts`) is backwards compatible: called with no options (or by any caller that hasn't opted in) it still returns the full message + tool-call history in one IPC call, exactly as before. Passing `{ limit }` and/or `{ limit, beforeMessageId }` opts into pagination instead — `beforeMessageId` cursors on the given message's `rowid` (insertion order, not `created_at`, since ISO-string ties are possible within the same millisecond) and returns the page immediately older than it, oldest-first like the full-history result. The returned `Session.has_more_messages` flag says whether an older page remains; it's always `false` for the non-paginated (full-history) call since nothing is left to page through. A stale `beforeMessageId` (message no longer exists) returns an empty page rather than silently re-fetching the newest one.
- **Loading older messages:** `TimelinePanel`'s Virtuoso list calls `useLoadOlderMessages()` from `startReached` — see "Timeline virtualization" above for the Virtuoso-side wiring (`firstItemIndex`, the in-flight guard). The fetched page is merged in via the store's `prependMessages(sessionId, messages, hasMore)` action, which de-dupes against already-loaded messages and updates `sessionHasMoreMessages[sessionId]` (a store field separate from the `sessions` map, so `mergeSessions()`'s metadata-refresh path — which never touches it — can't clobber it).
- **Page sizes are duplicated, not shared:** `DEFAULT_MESSAGE_PAGE_SIZE` (`electron/sessions.ts`), `INITIAL_MESSAGE_PAGE_SIZE` (`useSessionHydration.ts`), and `OLDER_MESSAGES_PAGE_SIZE` (`useLoadOlderMessages.ts`) are separate constants that happen to share a value (150) today — the renderer can only type-import from `electron/`, never value-import the Node-only module (same rule as the tool-round-cap bounds in `SettingsView.tsx`). Keep them in sync by hand if you change the default.

### State management (Zustand)

- `useSessionStore` — sessions, messages, streaming text, live tool calls, pending approvals, pending questions, terminal output, and `sessionAgents` (maps `sessionId → agentName | null`). Only `activeSessionId` is persisted (session data lives in SQLite). `sessionAgents` is restored from `session.agent` via `hydrateSession()` on navigation.
  - `streamingText` / `terminalOutput` / `sessionThinking` are display-only buffers appended to via plain string concatenation, so each is capped at `MAX_TEXT_BUFFER_LENGTH` (~200 KB) by a shared `appendCapped()` helper — once a buffer hits the ceiling, the head is dropped and prefixed with a `TRUNCATION_MARKER` rather than growing unbounded for the life of a session/turn (issue #182). The DB and provider transcripts remain the durable record; these are display-only.
- `useProjectStore` — projects list, active project. Only `activeProjectId` is persisted.

### Database

SQLite at `~/.aichemist/aichemist.db`. Schema: `projects` → `sessions` → `messages` → `tool_calls` (cascade deletes). Config stored as JSON in `projects.config`. Notable `sessions` columns:

| Column | Purpose |
|---|---|
| `agent TEXT` | Selected agent name (nullable) |
| `provider_state TEXT` | **Unified per-provider SDK session state (JSON).** One blob per session, one key per provider (`claude.sdkSessionId`, `copilot.{sessionId,agent,mcpFp}`). Owned by `electron/agent/provider-session-store.ts`. A new provider adds a key here — no schema change. |
| `disabled_mcp_servers TEXT` | JSON array of AIchemist-managed MCP server names disabled for this session. Filtered out by `loadManagedMcpServers({ excludeNames })` before injection. |
| `sdk_session_id TEXT` | **Legacy / dead write.** Superseded by `provider_state.claude.sdkSessionId`. Never written anymore, but read as a one-time fallback for pre-migration sessions (in `claudeProvider.run` and trace lookups); the runner backfills it into `provider_state` and NULLs this column so the fallback can't later resurrect a stale id. |
| `copilot_session_id` / `copilot_session_agent` / `copilot_session_mcp_fp TEXT` | **Legacy / dead write.** Superseded by `provider_state.copilot`. Never written anymore, but read as a one-time fallback for pre-migration sessions (in `runCopilotAgentTurn` and trace lookups); the runner backfills them into `provider_state` and NULLs these columns so the fallback can't later resurrect stale state. |

### Migrations — numbered, gated by `PRAGMA user_version`

`electron/db.ts` runs an ordered `MIGRATIONS` array gated by `PRAGMA user_version`: index `i` is schema version `i + 1` and runs exactly once, inside a transaction with the version bump (so a crash can't half-apply one). The array is **append-only** — never reorder, delete, or edit an existing entry; add new ones to the end (a plain `ALTER TABLE … ADD COLUMN`). v1 is the baseline (columns the old "hasColumn + ALTER on every open" loop used to add, now guarded by `addColumnIfMissing` so existing DBs at `user_version 0` upgrade cleanly).

### Provider session state — `ProviderSessionStore`

`electron/agent/provider-session-store.ts` exposes the app-wide singleton `providerSessionStore`: a read-through cache over `provider_state` where the **DB is the source of truth** and the in-memory map is a per-app-run fast path. API: `get(db, sessionId, provider)`, `set(db, sessionId, provider, state | null)` (write-through; `null` removes the slice and collapses an empty blob to `NULL`), `forget(sessionId)` (drop one cache entry, used on session delete), `reset()` / `_resetProviderSessionStore()` (test seam — clears the whole cache, DB untouched). Both Claude and Copilot read/write their slice through it; there is no longer a "seeded from DB" gate or an in-memory/DB normalization footgun.

### Session provider lock

Each session is locked to a single provider (`"anthropic"`, `"copilot"`, `"ollama"`, or `"openai-compatible"`) at creation. Switching providers mid-session loses context because each provider has its own session id and cannot resume the other's state. The canonical provider list is `PROVIDER_IDS` in `electron/providers.ts` (renderer display metadata in `src/lib/providers.ts`) — the provider pickers, probes fallback, and settings dropdowns all iterate it, so a new provider needs no per-component list edits.

- **Creation:** `SessionTabBar` shows a split button — the main `+` creates with the project default, and the chevron opens a menu to explicitly pick a provider. The renderer calls `ipc.createSession(projectId, providerOverride?)`.
- **Empty state:** When a project has no sessions, `TimelinePanel` renders `EmptyStateNewSession` with per-provider radio buttons plus a primary "Create a new session" button.
- **In-session:** `ModelPickerButton` filters its groups to the session's provider.
- **Runtime:** `AGENT_SEND` resolves `session.provider ?? project.config.provider` before dispatching to the matching runner in `electron/agent/runner.ts`.

### Ollama provider

`electron/agent/ollama.ts` implements a native provider against a locally running Ollama instance (via the `ollama` npm client).

- **No SDK session state:** every turn replays the full message history from SQLite (`loadHistory`) — there is no resume id to persist.
- **Turn loop:** streaming `chat()` with an in-process tool-calling loop capped at `readMaxToolRounds()` rounds (`AICHEMIST_MAX_TOOL_ROUNDS` setting, default 8 — see "Configurable tool-round cap" below). Tools are implemented locally (`tool-impls.ts`: write_file, delete_file, execute_bash, web_fetch, plus read_file/list_directory/glob) and approval-gated through the same `requiresApproval()` / `requestApproval()` path as the other providers. `ask_user` is not in `tool-impls.ts` — it is registered per-provider and plumbed through `electron/agent/question.ts` (`requestQuestion` / `resolveQuestion`). Managed MCP servers are reachable through `createManagedMcpBridge()`. When the cap is hit the turn returns its partial text plus a truncation notice (`emitToolRoundLimitNotice`) instead of throwing.
- **Model resolution:** never hardcode a model name — `resolveModel()` falls back to the first installed model from `listModels()`, and `OLLAMA_NO_MODELS_ERROR` is surfaced when none are installed. A selected agent's `model:` frontmatter overrides the session model for the turn (`resolveModelForTurn()`), matched against installed models via `resolveInstalledModel()` (untagged `codellama` → `codellama:latest`); an unknown agent model warns and falls back rather than failing the turn.
- **`delegate_task` tool:** lets the model delegate a self-contained sub-task to another installed Ollama model (fresh context, depth-limited; `ask_user` and MCP tools are unavailable in delegated turns). Shared constants/errors (`MAX_DELEGATION_DEPTH`, `SUB_AGENT_MAX_ROUNDS`, `SUB_AGENT_SYSTEM_PROMPT`, `delegationDepthLimitError`, `askUserUnavailableError`) live in `electron/agent/delegation.ts` and are reused by the OpenAI-compatible provider.
- **Skills & agents:** supported since Ollama became a first-class provider (PR #31) — `buildSystemPrompt()` appends the selected agent's file body (`readAgentFileSystemPrompt`) and the active skills context (`buildSkillsContext`) to the base system prompt. `AGENT_SEND` passes `skills`/`agent` through unchanged, and `AgentPickerButton` loads agents for Ollama sessions like the other providers.
- **Extended thinking / reasoning:** gated on model capability — `modelSupportsThinking()` reads `ollama.show()`'s `capabilities` and only then passes `think: true` to `chat()`, because requesting thinking from a non-reasoning model errors. A successful probe (or an absent `show`) is cached per model id (cleared by `_resetOllamaClientForTests`); a *transient* probe failure returns `false` without caching so a later turn retries instead of permanently disabling thinking. In the stream, `message.thinking` deltas map to `emitter.thinkingDelta()` (+ `recorder.reasoning()`); there is no explicit end marker, so the reasoning block is closed (`thinkingDone()`) when the first `content`/`tool_call` arrives or at end of stream. The probe is fail-safe (any error → no thinking, never breaks the turn), skipped for `noTools` turns, and `think` is never requested for delegated sub-agents (their output is internal). This lights up the same `Reasoning` component the other providers use.

### OpenAI-compatible provider

`electron/agent/openai-compat.ts` runs turns against user-configured OpenAI-compatible endpoints (LM Studio, vLLM, llama.cpp, Together, …) via `@ai-sdk/openai-compatible` + the AI SDK's `streamText`.

- **Endpoint registry:** `~/.aichemist/openai-providers.json` (`electron/openai-endpoints.ts`), shape `{ "endpoints": { "<name>": { baseURL, apiKey?, headers?, queryParams? } } }`. Written with mode 0600 (may contain keys). Endpoint names must not contain `/`. CRUD via `OPENAI_ENDPOINTS_READ` / `OPENAI_ENDPOINT_UPSERT` / `OPENAI_ENDPOINT_DELETE` (handlers in `settings-handlers.ts`, editor UI in **Settings → Providers**).
- **Composite model ids:** `sessions.model` stores `<endpoint>/<modelId>`, split on the FIRST `/` (`parseCompositeModelId`) so model ids containing slashes survive (`together/meta-llama/Llama-3-70b`). A bare model id is accepted only when exactly one endpoint is configured. One provider id covers any number of endpoints — don't add per-endpoint provider ids.
- **Per-agent model override:** a selected agent's `model:` frontmatter overrides the session model for the turn (`resolveTargetForTurn()` → `resolveOverrideTarget()`). To avoid a per-turn `/models` call, a composite `<endpoint>/<model>` override (referencing a configured endpoint) or a bare id with a single configured endpoint resolves directly — only a bare id with multiple endpoints lists models (`pickAgentModelTarget()`) to discover which one serves it. An unresolvable override falls back to the session model rather than failing the turn — `pickAgentModelTarget()` returns `matched` / `ambiguous` (a bare id served by multiple endpoints → warn to use the composite form) / `none`; it warns only when the model list was fetched but didn't resolve to exactly one endpoint, never when nothing could be listed.
- **No SDK session state:** like Ollama, every turn replays the full history from SQLite into `ModelMessage[]`. `withCurrentPrompt()` ensures the turn's prompt is the final user message (it may differ from the saved row — GitHub-issue augmentation — or be missing entirely for `skipPersistence` turns).
- **Turn loop:** one `streamText({ tools, stopWhen: stepCountIs(readMaxToolRounds()) })` call (`AICHEMIST_MAX_TOOL_ROUNDS`, default 8); the AI SDK drives the multi-step tool loop. Built-in tools are zod-schema `tool()`s whose `execute` goes through `runGatedTool` (same approval gate + tool_call persistence as Ollama); managed MCP tools are wrapped with `dynamicTool` + `jsonSchema()`. `fullStream` parts map to the emitter: `text-delta` → `delta`, `reasoning-delta`/`reasoning-end` → thinking events, `finish.totalUsage` → `usage`, `error` → turn failure. A final `finish.finishReason === "tool-calls"` means the step cap halted the loop mid-workflow, so a truncation notice (`emitToolRoundLimitNotice`) is appended to the turn text.
- **`delegate_task` tool:** like Ollama, lets the model delegate a self-contained sub-task to another model (a configured endpoint's model — composite `<endpoint>/<model>` or a bare id resolved via `resolveDelegateTarget`). The sub-turn runs a nested `streamText` with the shared `SUB_AGENT_SYSTEM_PROMPT`, a tighter `SUB_AGENT_MAX_ROUNDS` cap, a delta-suppressed emitter (`emitter.withoutDeltas()`), and fresh context (no history). Guardrails are depth-limited to `MAX_DELEGATION_DEPTH` (1) and `ask_user` is blocked in delegated turns; MCP tools are not offered to sub-agents. The shared constants/errors live in `electron/agent/delegation.ts` (reused by Ollama).
- **Model listing & probe:** `GET {baseURL}/models` per endpoint (5 s timeout, best-effort across endpoints — one dead endpoint doesn't hide the rest). The provider implements `AgentProvider.probe()` itself (30 s cache, `_resetOpenAiCompatProbeCache()` invalidated on endpoint CRUD), so `provider-probe.ts` needed no changes.
- **Test seams:** `_setFetch`, `_setClientFactory` (inject a `MockLanguageModelV3` from `ai/test` so the real `streamText` loop runs in tests), `_setEndpointsPathForTests`, `_resetOpenAiCompatProbeCache`. Tests in `electron/agent/openai-compat.test.ts` and `electron/openai-endpoints.test.ts`.

### Codex provider

`electron/agent/codex.ts` runs turns against **`@openai/codex-sdk`**. Unlike every other provider, this SDK is **not an HTTP client** — it spawns the **Codex CLI binary** and runs Codex as a self-driving coding agent that executes its own tools (shell, file edits, MCP) inside its own sandbox. This inverts the usual control model, so several conventions differ:

- **Two transports (per-turn switch).** Interactive turns run over the long-running **`codex app-server`** JSON-RPC transport (`electron/agent/codex-app-server.ts`) so Codex's `on-request` approvals bridge to AIchemist's approval UI; **noTools / nonInteractive turns** (read-only or unattended) keep the one-shot **`codex exec`** SDK transport. `codexProvider.run()` dispatches: `useAppServer = !noTools && !nonInteractive`. If the app-server can't come up (spawn/initialize/thread-start throws — including a synchronous `spawn` failure, since construction is inside the try), `runViaAppServer` returns `{ fallback: true }` and the turn re-runs on exec (degraded to `on-failure`), so interactive turns never hard-fail on the experimental transport. A failure *after* streaming begins is a real error and propagates. Both paths share the prologue (emitter, recorder, item sink, model, input, thread persistence) and the `TurnRunContext`.
- **Approval gate.** The exec transport can't do interactive callbacks, so Codex there just self-executes (`resolveSandboxPolicy()` maps the flags onto `sandboxMode`/`approvalPolicy`: `noTools` → read-only + never; `nonInteractive` → workspace-write + never; exec-fallback interactive → workspace-write + on-failure). The **app-server** transport uses `workspaceWrite` + **`on-request`** and bridges each `item/commandExecution/requestApproval` / `item/permissions/requestApproval` through `resolveCodexApproval()` (`electron/agent/codex-approval-bridge.ts`) onto the **existing** gate (`requiresApproval` → `SESSION_APPROVAL_REQUIRED` dialog → `resolveApproval`) — no new UI. Command approvals reply `{ decision: "approved" | "denied" }` (Codex `ReviewDecision` wire values — the one place to change if the experimental protocol shifts); permission (filesystem-write) requests reply with the granted subset `{ scope, permissions }` (v1 grants the full requested set on allow, none on deny). Already-trusted calls (session/project allowlist) auto-allow with no prompt.
- **Thread model:** exec uses `Codex.startThread(opts)` / `resumeThread(id, opts)` then `thread.runStreamed(input)`; the app-server uses `thread/start` / `thread/resume` then `turn/start` (its per-turn process resumes the persisted thread each turn). Both persist the thread id via `providerSessionStore` under the `codex` slice (`{ threadId }`) — one shared id, so a thread started on one transport resumes on the other. Model / sandbox / approval / `workingDirectory` are set at **thread creation**, not per-turn.
- **No system-prompt param.** Codex uses its own config, so the composed skills/agent-body/memory context (`buildSystemPreamble`) is **prepended to the turn input** rather than passed as `instructions`.
- **Event mapping:** `thread.started` → persist thread id; `item.completed` `agent_message` → `emitter.delta()` (whole-message chunks, not token deltas); `reasoning` → recorder; `command_execution` / `file_change` / `mcp_tool_call` / `web_search` items → `emitter.toolCall`/`toolResult` + recorder (reflected, not gated); `turn.completed` → usage (`cached_input_tokens` → `cache_read_input_tokens`); `turn.failed` / `error` → throw. The item→emitter/transcript reflection is **transport-agnostic**: `electron/agent/codex-item-mapper.ts` owns `createCodexItemSink()` (started/completed dedup + Changes-panel filtering) over a `NormalizedCodexItem` union; the exec path adapts SDK `ThreadItem`s via `fromSdkThreadItem()` in `codex.ts`, and the app-server path adapts its camelCase `item/*` payloads via `fromAppServerItem()` (in the mapper module — pure `unknown`-parsing), so both transports render identically. The app-server run loop maps `item.started`/`item.completed` through the sink and `turn.completed` usage via `emitAppServerUsage()` (best-effort field names). Test seam: `_setAppServerConnectorForTests` injects a fake JSON-RPC peer (no binary spawn) so the transport switch + approval bridge are unit-tested.
- **Managed MCP:** AIchemist-managed servers are injected via `CodexOptions.config` (`{ mcp_servers: toCodexMcpServers(loadManagedMcpServers({ excludeNames })) }`, honoring the per-session disable set), so Codex calls them and emits `mcp_tool_call` items. Because the SDK passes `--config` on every `codex exec` spawn, toggling a server takes effect next turn with NO resume-invalidation fingerprint (unlike Copilot). The Codex client is therefore built per-turn (not a cached singleton) with that config; `noTools` turns inject none. Test seam: `_setCodexFactoryForTests` captures the resolved `CodexOptions`.
- **Traces:** writes a native transcript (`createNativeTranscriptRecorder(sessionId, "codex")`); `trace-handlers.ts` routes `codex` to the native branch. `noTools` turns are not recorded.
- **Runtime binary:** the exec path lets the SDK resolve the `codex` binary internally (bundled `@openai/codex-<platform>` package, or `CODEX_CLI_PATH` → `codexPathOverride`). The **app-server** path spawns the binary itself, so `electron/agent/codex-binary.ts` (`resolveCodexBinary()`) mirrors the SDK's private resolver — platform/arch → target triple → `<platform-pkg>/vendor/<triple>/bin/codex` (+ `codex-path` dirs prepended to the child PATH via `spawnAppServerConnector`'s `pathDirs`). `CODEX_CLI_PATH` overrides; an unresolvable binary returns null → the connector falls back to PATH `"codex"` → a missing binary fails startup → the turn falls back to exec. Same node_modules layout the exec path already needs, so no new packaging requirement (the binary must still ship with the app). Auth uses the OpenAI API key (`getApiKey("openai")`); `OPENAI_BASE_URL` → `baseUrl`.
- **Model listing & probe** use a plain `GET {base}/models` (filtered to `gpt-`/`o1`/`o3`) — independent of the SDK, where `{base}` is `OPENAI_BASE_URL` (normalized, trailing slash stripped) or `https://api.openai.com/v1`. The same base override is passed to the SDK. Test seams: `_setCodexForTests`, `_setFetchForTests`, `_resetProbeCacheForTests`. Tests in `electron/agent/codex.test.ts`.

### Bounded history replay (Ollama / OpenAI-compatible, issue #292)

`loadHistory()` in both providers rebuilds the conversation from SQLite each turn, bounded by `electron/agent/history-budget.ts`: history is split into atomic **units** (a user message, or an assistant message + its tool calls/results — never split by a trim), kept newest-first within `computeHistoryBudget()` (70% of the model's context window minus system prompt + current prompt; token estimate ≈ chars/4). The dropped-unit count is rounded up to a multiple of `TRIM_BATCH_UNITS` so the replayed prefix stays stable across turns (prompt/KV cache). Historical tool results are truncated to `MAX_REPLAYED_TOOL_RESULT_CHARS` (full result stays in SQLite). Context window: Ollama reads `*.context_length` from the cached `show()` probe; OpenAI-compatible uses an optional `contextWindow` field on the endpoint entry, else `DEFAULT_CONTEXT_WINDOW_TOKENS` (32768). SQL is constant per turn: messages via cached `stmt()` ordered by `rowid`, tool calls via `loadToolCallsForSession()` (single join). `selectInlineImages()` is async and caches base64 by path+size+mtime (small LRU; `_resetInlineImageCache()` test seam). Compaction (summarizing dropped context) is not implemented.

### Message attachments

Users attach files via the paperclip / drag-drop / paste in `InputBar`. `SAVE_MESSAGE` takes `attachments: [{ name, mediaType, dataUrl }]`; `electron/attachments.ts` writes the bytes to `~/.aichemist/attachments/<sessionId>/` (not the project, not SQLite) and only the metadata (`MessageAttachment`: name, media type, size, absolute path) is stored in `messages.attachments` (migration v10). The folder is removed with the session.

- **Every provider** gets the files by path: `executeAgentTurn` appends a note listing absolute paths to the turn prompt (`appendAttachmentsToPrompt`; the stored message content stays clean), and the history-replay providers apply the same note in `loadHistory`. Ollama / OpenAI-compatible `read_file` is project-confined but explicitly allows paths inside the attachments root.
- **Vision input (Ollama / OpenAI-compatible):** image attachments are also sent as real image data. `selectInlineImages()` bounds this to the newest `MAX_VISION_IMAGES` (4) eligible images across the replayed history (png/jpeg/gif/webp, ≤ 8 MB); older ones keep only the path note. Ollama gates on `show()` capabilities including `"vision"` (the same single cached probe that answers `"thinking"`, `getModelCapabilities()`) and sends base64 `images`. OpenAI-compatible has no capability flag, so it always offers image parts and, if the request fails before any output/tool call, retries once text-only with a visible notice instead of breaking every later turn of the session.
- **Previews in the timeline:** sent image attachments render as fixed-size thumbnails (click to enlarge) in `MessageAttachmentChips`. The renderer never supplies a path: it calls `READ_ATTACHMENT_IMAGE { messageId, attachmentId }`, the handler resolves the attachment from the DB and `readAttachmentDataUrl()` returns a `data:` URL (png/jpeg/gif/webp ≤ 8 MB only — SVG excluded; the file must resolve inside the attachments root). Previews are cached in a small module-level map because the virtualized timeline remounts bubbles on scroll; a failed read falls back to the plain chip.
- `withCurrentPrompt()` in both providers swaps the last user message's text for the (augmented) prompt but must preserve its inlined images.

### Configurable tool-round cap (self-driven providers)

The Ollama and OpenAI-compatible providers run their tool loop in-process and so need an explicit cap (the SDK-backed Claude / Copilot providers are bounded by the context window instead). The cap is the `AICHEMIST_MAX_TOOL_ROUNDS` app setting (`electron/settings.ts`), surfaced in **Settings → Defaults**.

- `parseMaxToolRounds()` parses + clamps to `[MIN_MAX_TOOL_ROUNDS, MAX_MAX_TOOL_ROUNDS]` = `[1, 100]`, defaulting to `DEFAULT_MAX_TOOL_ROUNDS = 8` for empty / invalid input. `readMaxToolRounds()` reads it from settings; both providers call it once per turn (so a saved change takes effect on the next turn, no restart).
- When the cap is hit, the turn does **not** throw — it returns its partial text with a user-visible truncation notice from `emitToolRoundLimitNotice()` (`electron/agent/turn-emitter.ts`), which both streams the notice as a `delta` and returns the text to append to the persisted message. Ollama detects this when the loop exhausts its rounds; OpenAI-compatible detects it via the final `finish.finishReason === "tool-calls"`.
- The renderer mirrors the `[1, 100]` bounds as plain numbers in `SettingsView.tsx` (it can only type-import from `electron/settings`, never value-import the Node-only module).

---

## Traces (transcript-based)

The Traces tab does **not** use an in-memory tracer. Instead, every provider has a structured session transcript on disk, and we parse it on demand (non-blocking reads) into `TraceSpan[]`. The SDK-backed providers (Claude, Copilot) get theirs from the SDK; the self-driven providers (Ollama, OpenAI-compatible) write their own (see below).

| Provider | Transcript path | Parser |
|---|---|---|
| Claude | `~/.claude/projects/<encoded-cwd>/<sdk_session_id>.jsonl` | `electron/claude-transcript.ts` |
| Copilot | `~/.copilot/session-state/<copilot_session_id>/events.jsonl` | `electron/copilot-transcript.ts` |
| Ollama / OpenAI-compatible | `~/.aichemist/traces/<sessionId>/events.jsonl` | `electron/native-transcript.ts` |

### Native-provider transcripts — `electron/native-transcript.ts`

Ollama and OpenAI-compatible run an in-process tool loop and have no SDK session id, so they write their own JSONL transcript keyed by **app `sessionId`** (not an SDK id). Each turn a `NativeTranscriptRecorder` (`createNativeTranscriptRecorder(sessionId, provider)`) appends events: `turn_start` first (so the live turn span exists), then `tool_call` / `tool_result` as they happen (id-paired into tool spans), then a folded `reasoning` + `usage` summary and `turn_end` at the end. The two providers call `turnStart` / `turnEnd` (in a `finally`, with success/error status) and record reasoning/usage; **tool events are recorded in the shared `runGatedTool`** via an optional `recorder` on `GatedToolContext` (unset for the SDK providers, so they're unaffected). `noTools` turns (text-only PR-draft generation) are not recorded. Writes are fail-safe — a transcript I/O error can never break a turn. Test seam: `_setNativeTracesRootForTests(dir | null)`.

### Resolving a session's transcript — `electron/trace-source.ts`

`resolveTraceSource(db, sessionId)` and `loadTranscriptSpans(db, sessionId)` are the shared resolution logic: dispatch by provider — reads the SDK session id from `provider_state` (`claude.sdkSessionId` / `copilot.sessionId`), falling back to the legacy `sessions.sdk_session_id` / `copilot_session_id` columns for pre-migration sessions, then locates + parses the corresponding file. When neither SDK id exists, it resolves the session's **effective provider** (`session.provider ?? project.config.provider`) and, for the self-driven providers (Ollama / OpenAI-compatible / Codex), reads the native transcript at `~/.aichemist/traces/<sessionId>/events.jsonl`. Resolving by provider rather than file existence lets a watcher bind before the first turn has written the file. Two consumers: the `GET_TRACES` IPC handler (below) and the usage-ledger backfill (`electron/usage-backfill.ts`, see the Spending section) — both need to locate a session's transcript the same way, so this logic isn't duplicated between them.

### IPC surface

- **`GET_TRACES({ sessionId })`** in `electron/ipc/trace-handlers.ts` — thin wrapper over `loadTranscriptSpans()`.
- **`TRACE_BIND_TRANSCRIPT({ sessionId })`** — sets up an `fs.watch` watcher (directory-level, with a 1 s stat-poll safety-net for macOS) on the transcript file and streams the full rebuilt span list as **one** `SESSION_TRACE_BATCH` message per change (not one `send` per span — that was O(n) IPC messages per transcript append, see issue #180). The `TracesPanel` calls this when the tab opens. The renderer merges a batch in a single `addOrUpdateTraceSpans()` store `set`, keyed by span id per session, instead of one `set` per span.

### Copilot turn grouping — anchor on `interactionId`, not `turnId`

Copilot emits a cascade of inner `assistant.turn_start` / `assistant.turn_end` pairs per user prompt — one per tool-call batch. All inner turns for a single user message share the same `interactionId`, while `turnId` increments per inner step.

`copilotEventsToSpans()` anchors turn spans on `interactionId` so a single user prompt becomes a single user-visible turn that wraps the full chain of reasoning + tool calls:

- Turn span id: `turn:copilot:<sid>:<interactionId>`
- Tool spans use `currentTurnSpanId` as `parentId` regardless of which inner `turn_start` they arrived under
- `outputTokens` and `reasoningText` from all inner `assistant.message` events with the same `interactionId` accumulate onto the single turn
- The previous interaction's turn finalizes to `success` when a new `user.message` with a different `interactionId` appears
- End-of-stream promotes the last turn to `success` iff it saw at least one `assistant.turn_end`

**If you add a new Copilot event type** that carries an `interactionId`, route it through the current-interaction map rather than `currentTurnId`, or the tab will regress to one-row-per-inner-turn.

### Claude transcripts

Claude's `.jsonl` format has one line per SDK message. `claude-transcript.ts` builds turns from `user`/`assistant` blocks and tool spans from `tool_use` / `tool_result` content items. Stable ids: `turn:claude:<sdk_session_id>:<messageIndex>` and `tool:<tool_use_id>`.

### Session ID lookup

Traces only appear once the session has run at least one turn — that's when the SDK session id (`provider_state.claude.sdkSessionId` / `provider_state.copilot.sessionId`) is first populated. Before then, `GET_TRACES` returns an empty array. Don't add a fallback that synthesizes spans from `tool_calls` rows; the transcript is the source of truth.

---

## Spending (epic #155)

A cross-provider spend ledger + cost engine + budget model, surfaced in a dedicated **Spending** tab (`ToolStrip` + `ContextPanel` → `SpendingPanel.tsx`). Aggregates across every provider — deliberately not gated by the session's provider lock the way Skills/MCP/Memory are. A **This project / All projects** scope toggle switches between the active project and an app-wide rollup (the panel falls back to All projects when no project is open); the all-projects view adds a per-project breakdown table.

| Module | Role |
|---|---|
| `electron/usage-ledger.ts` | `usage_ledger` SQLite table (migration v5) — one row per completed turn (`recordUsage()`, called from `electron/agent/runner.ts` after every turn) plus aggregation queries (`getUsageTotals`, `getUsageByProvider`, `getUsageByProviderModel`, `getUsageByDay`, …). `session_id` is deliberately FK-free (deleting a session must not delete the spend it incurred); only `project_id` cascades. |
| `electron/pricing.ts` + `electron/pricing-overrides.ts` | `estimateCost({ provider, model, usage })` prices a usage row via `tokenlens`'s bundled catalog, with manual overrides (`~/.aichemist/pricing-overrides.json`) taking priority. Returns a `CostConfidence` (`exact` / `estimated` / `unknown`, `src/types/index.ts`) — `estimated` for providers with known partial token fidelity (Copilot, Ollama), `unknown` when nothing prices the provider/model (never silently `0`). |
| Provider-reported usage (migration v11) | `usage_ledger.reported_cost_usd` / `premium_requests` (nullable). Providers report through `TurnEmitter.reportedUsage()` (session-keyed like `usage()`, read by the runner via `getLastReportedUsage()` and passed to `recordUsage({ reported })`). **Claude:** the Agent SDK's `result.total_cost_usd` is cumulative per SDK session, so `reportedClaudeTurnCost()` differences it against the baseline stored in `provider_state.claude.costTotalUSD` (fresh session → whole total; resumed with no baseline → `null`, falls back to the estimate); skipped when any `modelUsage[*].costBasis` is `"unknown"`. It includes subagent calls, unlike the token usage. **Copilot:** `assistant.usage` events' `cost` multipliers summed into premium requests (`addPremiumRequests()` — skips calls with an `initiator` and BYOK). The priced ledger queries split each provider+model group on `has_reported_cost`; always price them with `costUsageGroup()` (`pricing.ts`), which uses the reported sum as `exact` and otherwise falls back to `estimateCost()`. |
| Copilot plan quota | `SPENDING_COPILOT_QUOTA` → `getCopilotQuota()` (`copilot.ts`), wrapping the SDK's experimental `client.rpc.account.getQuota()` (5 s timeout, never throws → `{ ok: false, reason }`). Short-circuits without starting the CLI when there's no `GITHUB_TOKEN` or Copilot is in `AICHEMIST_DISABLED_PROVIDERS`. Rendered as the "Copilot plan" card in `SpendingPanel`. |
| `electron/budget.ts` + `electron/budget-status.ts` | `~/.aichemist/budget.json` — a global USD budget + optional per-provider overrides, resetting daily/weekly/monthly. `computeBudgetStatus()` resolves the current period's spend (via the ledger + pricing engine) into remaining balance + burn rate. |
| `electron/spending.ts` | `getSpendingSummary()` — combines the ledger + pricing engine into a time-range-filtered per-provider breakdown plus lifetime total; backs `SPENDING_GET_SUMMARY`. Scoped to `projectId` when given; omitted/`null` rolls up every project and also fills `byProject` (priced via `getUsageByProjectProviderModel()`, names joined from `projects`). |
| `src/components/settings/sections/SpendingSection.tsx` | Settings → Spending hub section — budget editor + pricing overrides. |

### Usage-ledger backfill — `electron/usage-backfill.ts` (issue #160)

Sessions run before the ledger shipped have no `usage_ledger` rows, so they'd show as permanent $0 spend. `backfillUsageLedger(db)` closes that gap by reconstructing usage from each session's trace transcript (via `electron/trace-source.ts`, shared with `GET_TRACES` — see the Traces section above), inserting one ledger row per completed turn with `source: "backfill"` (vs. `"live"` for turns recorded via the normal runner path — migration v6).

- **Scope/idempotency:** only backfills a session that has **zero** ledger rows at all. A session already recording live usage is left alone rather than partially topped up — filling only the pre-ledger gap for a session used both before and after the ledger shipped would need per-turn de-duplication against the transcript, which is out of scope (epic #155 rules out retroactive correction of historical turns). Re-running is a no-op for anything already backfilled.
- **Fail-safe:** wrapped in a per-session try/catch so one unreadable/corrupt transcript can't abort the run for the rest; the underlying transcript parsers are themselves fail-safe (return `[]` rather than throwing).
- Runs fire-and-forget on every app startup (`electron/main.ts`, after `recoverStaleSessionStatuses`) — cheap because already-covered sessions are skipped by a single indexed lookup, so no one-shot flag is needed.

### Shared trace resolution — `electron/trace-source.ts`

`resolveTraceSource(db, sessionId)` / `loadTranscriptSpans(db, sessionId)` hold the provider-dispatch + transcript-loading logic once, used by both `GET_TRACES` (`electron/ipc/trace-handlers.ts`) and the usage-ledger backfill above. See the "Resolving a session's transcript" subsection under Traces for details.

---

## Agent Selection

The app has a VS Code-style **agent picker** in the input bar (`src/components/session/AgentPickerButton.tsx`). It replaces the old Agents tab (which is now the **Skills** tab, showing only skills/tools from `.agents/skills/`).

### How it works

1. User clicks the agent picker button next to the message input.
2. The dropdown loads available agents (lazy, cached after first fetch) via `ipc.getClaudeAgents()` or `ipc.getCopilotAgents()` depending on the active provider.
3. Selecting an agent calls `ipc.updateSessionAgent(sessionId, agentName)` — persisted to `sessions.agent` in SQLite.
4. On the next `agentSend`, the runner picks up the agent and activates it:
   - **Claude:** `options.agent = agentName` passed to Claude Code SDK (for SDK built-ins) or the agent file body injected as `systemPrompt`
   - **Copilot:** agent file body injected as `systemMessage: { mode: "replace" }` in the session config. If the agent changed since the last turn, the old SDK session is discarded so the new system message takes effect from turn 1. Lookup order: Copilot agent files → Claude agent files (cross-provider fallback for agents selected via Command Palette), resolved together with the agent's `model:` override by `resolveSelectedAgent()`.

   **Per-agent `model:` frontmatter** is honored across all providers — Claude (`claude.ts`), Copilot (`sessionConfig.model`), Ollama, and OpenAI-compatible all override the session model for the turn when the selected agent file declares one (see each provider's section for validation/fallback details).
5. Selected agent name is shown on the session tab as a `Bot` icon badge (visible on all tabs, not just the active one).

### Agent file format

Both Claude and Copilot agents use the same frontmatter format:

```markdown
---
name: my-agent
description: What this agent does
---
System prompt / instructions here.
```

### Agent discovery locations

| Provider | Locations scanned |
|---|---|
| Claude | `~/.claude/agents/*.md` + SDK `supportedAgents()` |
| Copilot | `.agents/copilot-agents/*.md` (project) and `~/.github-copilot/agents/*.md` (global) |

### Viewing and editing agents

- **Eye icon** — opens `AgentEditorModal` with `readOnly=true`: renders the agent's markdown body via `Streamdown` (frontmatter stripped), no Save/Delete, "Close" instead of "Cancel". Available for all agents including SDK built-ins (which show name + description since they have no file path). The `AgentPickerButton` keeps this inline viewer.
- **Pencil icon** — opens `AgentEditorModal` in edit mode. Only shown for agents where `agent.editable !== false && agent.path`.

> **Configuration vs activation (settings hub overhaul):** `AgentPickerButton` stays the per-session **selection** surface (and inline read-only viewer). Its **edit** (pencil) and **New agent…** affordances deep-link to the Agents hub section (`openSettings({ scope: "app", id: "agents" })`) instead of editing inline. The hub section is `src/components/settings/sections/AgentsSection.tsx` — lists `getCopilotAgents` (Copilot) / `getClaudeAgents` (every other provider, since they read Claude agent files), view/edit/create via `AgentEditorModal`. Provider-aware via the resolved hub provider (active session's, falling back to `AICHEMIST_DEFAULT_PROVIDER`), collapsed to the file provider (`copilot` vs `anthropic`) that owns the files. (`AgentsPanel` is legacy and no longer mounted.)

---

## Skills Panel

`src/components/session/SkillsPanel.tsx` lists skills discovered from three source tiers (priority order). The exact paths depend on the active session's provider:

| Tier | Claude session | Copilot session |
|---|---|---|
| **Project** | `<projectPath>/.agents/skills/*/` | `<projectPath>/.agents/skills/*/` |
| **Global** | `~/.claude/skills/*/` | `~/.agents/skills/*/` |
| **Plugin** | `~/.claude/plugins/installed_plugins.json` → each install's `skills/*/SKILL.md` | `~/.copilot/installed-plugins/<scope>/<plugin>/skills/*/SKILL.md` |

> **Configuration vs activation (settings hub overhaul):** the panel is the per-session **activation** surface (the card-body click toggles a skill on/off; the eye opens a read-only viewer inline). **Creating / editing** skills moved into the hub: the panel's pencil and **New Skill** affordances now deep-link to the Skills hub section (`openSettings({ scope: "app", id: "skills" })`) rather than opening an inline editor. The hub section is `src/components/settings/sections/SkillsSection.tsx` — lists `listSkills(projectPath, provider)`, view/edit/create via `SkillEditorModal` rendered inline. It is provider-aware via the resolved hub provider (active session's provider, falling back to `AICHEMIST_DEFAULT_PROVIDER` when the hub is opened with no session); `SettingsView` passes that down, and `SkillEditorModal` gained a `providerOverride` prop so a standalone-hub create still lands in the correct provider's global dir.

Skills with a higher-priority source suppress same-named skills from lower tiers. A fourth, lowest tier, `"builtin"`, lists the bundled `create-canvas` skill for every provider (read-only: eye viewer, no pencil; `builtinSkills()` in `skills-discovery.ts`). `SkillInfo.source` controls panel behaviour:

- **`"user"` skills** (project/global) — show pencil icon; click deep-links to the hub Skills section.
- **`"plugin"` skills** — pencil icon hidden (read-only); eye opens the inline viewer.

Each card supports three interactions:

- **Click card body** — toggles the skill on/off for the active session (persisted via `ipc.updateSessionSkills`).
- **Eye icon** (hover) — opens `SkillEditorModal` with `readOnly=true` to view the skill's rendered markdown.
- **Pencil icon** (hover, user skills only) — opens `SkillEditorModal` in edit mode to modify `SKILL.md`.

A **New Skill** button at the bottom opens `SkillEditorModal` with `skill=null` (create mode).

### Filtering & search

Above the skill list, the panel exposes:

- A **search input** that case-insensitively matches against the skill's `name`, `description`, and `plugin` fields.
- A row of **source filter chips** (`project` / `global` / `plugin`), each toggleable with a count of skills in that source. All sources are enabled by default. Both filters compose (search AND chip filter).
- The empty state distinguishes between "no skills installed", "no skills match the filters", and `No skills match "<query>"`.

The info (i) tooltip describing skill discovery paths lives on the right-panel header beam (next to the SKILLS title), exported from `SkillsPanel.tsx` as `SkillsHeaderInfo` and rendered by `ContextPanel.tsx`.

### Skill discovery implementation

`scanSkillsDir()` in `electron/skills-discovery.ts` reads skill descriptions from `SKILL.md` frontmatter first (falls back to `README.md`). `scanPluginSkills()` reads `~/.claude/plugins/installed_plugins.json`, picks the most-recently-updated install per plugin, and walks `<installPath>/skills/*/SKILL.md`. `scanCopilotPluginSkills()` walks `~/.copilot/installed-plugins/<scope>/<plugin>/skills/*/SKILL.md` directly (no manifest file).

`LIST_SKILLS` accepts `{ projectPath, provider }` (or a bare `projectPath` string for back-compat — treated as Claude). The handler branches on `provider` to choose between the Claude and Copilot global/plugin scanners. The renderer (`SkillsPanel`) passes `useActiveSessionProvider()` so the listing always matches the active session's provider lock.

`buildSkillsContext()` in `electron/agent/skills.ts` resolves SKILL.md content for active skills. It searches **all** known locations in priority order (project → Claude global → Copilot global → Claude plugins → Copilot plugins) so a toggled skill is injectable regardless of which provider runs the turn. Two module-level lazy caches (`pluginSkillPathCache`, `copilotPluginSkillPathCache`) map skill name → dir path; call `_resetPluginSkillCache()` in tests to reset both.

### Slash command palette

Typing `/` in the message input opens a floating popover listing skills and built-in actions. Selecting a skill adds a one-shot badge (applied to that message only, not persisted to the session). Built-in actions: `/new`, `/clear`, `/help`, `/agent`. See `src/components/session/SlashCommandPopover.tsx` and `InputBarInner` in `src/components/session/InputBar.tsx`.

### SkillEditorModal / AgentEditorModal — readOnly prop

Both modals accept `readOnly?: boolean`. When `true`:
- The file is still loaded via `ipc.readFile` (or `ipc.readFile` with `skill.path/SKILL.md`)
- Content is rendered as markdown via `Streamdown` (frontmatter stripped with `stripFrontmatter()`)
- Save and Delete buttons are hidden; "Cancel" becomes "Close"
- Title changes from "Edit X — name" to "X — name"

---

## API Keys / Config

Place in `~/.aichemist/.env` — loaded at startup by `electron/config.ts` via `dotenv`.

| Variable | Effect |
|---|---|
| `ANTHROPIC_API_KEY` | Primary Anthropic key |
| `ANTHROPIC_AUTH_TOKEN` | Fallback key (checked when `ANTHROPIC_API_KEY` is absent) |
| `ANTHROPIC_BASE_URL` | Custom base URL / proxy endpoint |
| `ANTHROPIC_DEFAULT_SONNET_MODEL` | Override any model ID containing `"sonnet"` |
| `ANTHROPIC_DEFAULT_HAIKU_MODEL` | Override any model ID containing `"haiku"` |
| `ANTHROPIC_DEFAULT_OPUS_MODEL` | Override any model ID containing `"opus"` |
| `GITHUB_TOKEN` | GitHub Copilot key |
| `CLAUDE_CODE_PATH` | Explicit path to the `claude` CLI binary |

Model overrides match by substring (e.g. `claude-sonnet-4-6` → overridden by `ANTHROPIC_DEFAULT_SONNET_MODEL`).

---

## AI Elements

The AI Elements skill is installed at `.agents/skills/ai-elements/`. Reference docs for every component live at `.agents/skills/ai-elements/references/<component>.md`.

**Migration to shadcn AI Elements (in progress):** the shadcn/ui AI Elements docs describe moving each `ai-elements/*.tsx` wrapper onto shadcn primitives (`ui/trace`, `ui/progress`, `ui/bubble`, …) while keeping its exports and props. Migrated so far: `task`, `file-tree`, `context`, `message`, `reasoning`, `tool`, `shimmer`, `prompt-input`. Notes:
- `message`: our `Message` wraps its children in shadcn's `MessageContent` (a column body) because `TimelinePanel` puts labels/chips/bubble as siblings, and keeps the `group` + `is-user`/`is-assistant` classes for role-based styling. Our `MessageContent` is a shadcn `Bubble` (variant derived from role).
- `tool` / `reasoning` render Trace lines (no status badge); `tool` highlights JSON through `ui/code-block` + `useHighlightedCode` (`src/lib/hooks/`, shiki via `src/lib/highlighter.tsx` — add languages there).
- `ChangesPanel`'s diffs render through `DiffBlock` (`src/components/session/DiffBlock.tsx`) on `ui/code-block`: `parseUnifiedDiff()` (`src/lib/parseUnifiedDiff.ts`) turns a unified diff into typed rows (file header / hunk / added / removed / context, tracking `@@` line counts so a removed `-- sql comment` isn't mistaken for a `---` header), `CodeBlockLine` variants draw the `+`/`−` markers and tints, and `languageForPath()` (`src/lib/languageForPath.ts`) picks the highlighter language from the file extension (unknown → unhighlighted). The old shiki `ai-elements/code-block.tsx` was deleted.
- `shimmer` is the pure-CSS `shimmer` utility from `shadcn/tailwind.css` (the `motion` dependency was dropped).
- `prompt-input` was already built on `ui/input-group`; the migration only adjusted the textarea padding, the action-menu trigger (outline, round) and the submit button (round, up-arrow). `PromptInputHeader` is unchanged — nothing uses it and this copy has no attachment chip component.
- **Not migrated:** `terminal` (shadcn's is a collapsible one-line Trace, which doesn't fit `InteractiveTerminal`'s full-height xterm chrome), `conversation` (conflicts with the Virtuoso timeline), and `model-selector` (shadcn's version swaps the Dialog for a DropdownMenu, which has no search field; `ModelPickerButton` is the only consumer of the picker and relies on search for long local-model lists — `ModelSelectorLogo`/`Name`/`LogoGroup`, the only parts shadcn keeps unchanged, are what other components import).
- When adding registry items, don't run `shadcn add` blindly — it adds an unrelated `cn` npm package; write the file with `cn` from `@/lib/utils` instead.

**Critical — no `useChat`:** AI Elements examples use `useChat` from `@ai-sdk/react`, which requires an HTTP endpoint and **does not work in Electron**. This project drives AI Elements components from Zustand state updated by push events from the main process. Do not use `useChat`.

**`@/` alias required** for all AI Elements imports (`@/components/ai-elements/...`). Configured in both `vite.config.ts` (`resolve.alias`) and `tsconfig.json` (`paths`).

### UI component gotchas

**`DropdownMenu` uses Base UI, not Radix UI.** `src/components/ui/dropdown-menu.tsx` wraps `@base-ui/react/menu`. Base UI's `Menu.Item` fires `onClick`, **not** `onSelect`. Always use `onClick` on `DropdownMenuItem` — `onSelect` silently does nothing.

**`DropdownMenuTrigger` does not support `asChild`** — style it directly with `className`.

**`ModelSelectorTrigger` does not support `asChild`** — style it directly with `className`.

---

## Key Conventions

### Path alias

`@/` resolves to `src/` — always use it for non-relative imports within `src/`.

### Types

`src/types/index.ts` defines shared types mirroring the SQLite schema. Field names use **snake_case**. Do not rename them to camelCase.

### Styling

Tailwind CSS v4 (via `@tailwindcss/vite` plugin). UI primitives are shadcn/ui components in `src/components/ui/`. Use `cn()` from `src/lib/utils.ts` for conditional class merging.

**⚠️ Tailwind v4 does not scan `node_modules`:** If a third-party component (e.g. `streamdown`) renders Tailwind arbitrary-value classes from its dist bundle, those classes will never be generated. Add explicit CSS rules in `src/index.css` instead of relying on those classes being present. Example: streamdown's syntax-highlighted token spans write color values as inline CSS custom properties (`--sdm-c`, `--shiki-dark`); `index.css` has `[data-streamdown="code-block"] span { color: var(--sdm-c, inherit); }` to apply them.

### Code splitting

The renderer has no route-based bundler, so heavy surfaces are `React.lazy` + `Suspense`-split explicitly instead of shipping in the initial chunk (issue #181): `SettingsView` and `WorkflowsView` in `AppShell.tsx`, `TracesPanel` and `InteractiveTerminal` in `ContextPanel.tsx`. All four are already gated behind a store flag or tab check, so the `Suspense` boundary just replaces an instant swap with a `<Spinner />` fallback while the chunk fetches. Follow the same pattern (`lazy(() => import("./X").then((m) => ({ default: m.X })))`, named export) for any new panel that pulls in a large dependency and isn't needed at first paint.

The `mermaid` and `math` (KaTeX) Streamdown plugins are similarly deferred: `src/components/ai-elements/streamdown-plugins.ts` exports `useStreamdownPlugins()`, which starts with only the lightweight `cjk`/`code` plugins and dynamically imports `@streamdown/math` + `@streamdown/mermaid` on first render (module-level cached promise, so every consumer shares one fetch). `MessageResponse` (`ai-elements/message.tsx`) and `ContextPanel`'s `MemoryFileViewer` both use this hook rather than statically importing the plugin packages.

`ANALYZE=true bun run build` writes `dist/renderer/bundle-stats.html` (via `rollup-plugin-visualizer`, wired in `electron.vite.config.ts`) — a treemap of the renderer bundle for checking code-split wins before/after a change.

### Tooltips

Use `<WithTooltip label="…">` from `src/components/ui/with-tooltip.tsx` for hover hints on interactive controls. It wraps the Base UI `Tooltip` primitives via the `render` prop (Base UI does not support `asChild`). Pair `label` with `aria-label` (or visible text) on the inner element so the control stays accessible to screen readers and discoverable in tests via `getByLabelText`. Avoid native `title=` on the same element — it would race with the Tooltip and create a duplicate browser tooltip. The global `TooltipProvider` is mounted in `src/App.tsx`.

### Provider-aware right panel

The right-side context panels (Skills, MCP, Memory) filter their content to the active session's provider, matching the per-session provider lock. Use `useActiveSessionProvider()` from `src/lib/hooks/useActiveSessionProvider.ts` — it resolves the session's `provider` and falls back to the active project's default for legacy sessions, returning a `Provider` (`"anthropic" | "copilot" | "ollama" | "openai-compatible"`) or `null`.

- **MCP** (`McpServersPanel`) filters its rows by `source`: Claude sessions see `claude`/`both`, Copilot sees `copilot`/`both`. AIchemist-managed servers (`source: "aichemist"`) are passed through to **both** providers.
- **Memory** (`MemoryPanel`) is provider-aware: it passes the provider into `LIST_MEMORY`, which resolves the store per provider — Claude reads the SDK-owned `~/.claude/projects/<cwd>/memory`, while every other provider (Ollama, OpenAI-compatible, Copilot) reads `memoryDir(projectPath)` (`~/.aichemist/memory/<cwd>`, owned by `electron/agent/memory.ts`) — one shared store so memory is portable across providers for a project. Copilot injects the same `buildMemoryContext()` block into its `systemMessage` (via `composeCopilotSystemMessage`) and registers `write_memory`/`read_memory`/`delete_memory` as `defineTool`s; memory is deliberately kept OUT of the resume-invalidation fingerprint (a memory write must not churn the SDK session — `resumeSession` ignores an updated systemMessage anyway, and `read_memory` recalls notes on demand).
- **Skills** (`SkillsPanel`) passes the provider through to `LIST_SKILLS` so the backend scans the right global / plugin paths (see Skills Panel section).

---

## Provider availability probes

`electron/agent/provider-probe.ts` ships lightweight liveness checks per provider so the new-session UI can grey out providers that aren't usable on this machine (missing key, Ollama not running, etc.) before the user picks them.

| Provider | Probe |
|---|---|
| **anthropic** | `POST ${ANTHROPIC_BASE_URL ?? "https://api.anthropic.com"}/v1/messages` with `max_tokens: 1` and `anthropic-version: 2023-06-01`, 5 s timeout. This is the endpoint the SDK actually uses, so the probe also works behind enterprise proxies that only forward `/v1/messages`. Auth: tries `x-api-key` (`ANTHROPIC_API_KEY`) first; on 401 falls back to `Authorization: Bearer ${ANTHROPIC_AUTH_TOKEN}` if set. If neither env var is set, reports ok when the user is signed in through the Claude CLI: `hasClaudeLogin()` (`electron/claude-login.ts`) asks `claude auth status --json` (the login is in the Keychain on macOS), falling back to `CLAUDE_CODE_OAUTH_TOKEN` / `<CLAUDE_CONFIG_DIR>/.credentials.json`. The app never signs in or touches tokens itself. In that mode `getClaudeModels()` lists models via the SDK's `supportedModels()`, since the REST endpoint needs a key. Status mapping: `400/406/429` = ok (auth processed); `401/403` = "invalid key"; `404` = "check ANTHROPIC_BASE_URL"; `5xx` = HTTP status; network error = error message. |
| **copilot** | `GITHUB_TOKEN` set → wraps `copilotProvider.listModels()` with a 5 s timeout. Empty array or throw = not ok. |
| **ollama** | Wraps `ollamaProvider.listModels()` with a 5 s timeout. Empty array or throw = not ok. |
| **openai-compatible** | Provider-owned `probe()` on `openaiCompatProvider` (not in `provider-probe.ts`): no endpoints configured = not ok with guidance; otherwise `GET /models` across endpoints, ok when ≥1 model is reachable. Own 30 s cache, reset on endpoint CRUD. |

**Caching** mirrors `mcp-probe.ts`: 30 s in-memory, keyed by provider id. `force: true` bypasses. The hook re-probes on Electron `BrowserWindow.focus`; the cache absorbs spurious focus events. Providers can instead implement `AgentProvider.probe()` (takes precedence; caching is then the provider's responsibility).

**Test seams:** `_setFetch`, `_setCopilotListModels`, `_setOllamaListModels`, `_setClaudeLoginCheck`, `_resetProviderProbeCache`. Tests in `electron/agent/provider-probe.test.ts`.

**IPC:** `PROBE_PROVIDERS` channel, handler in `electron/ipc/settings-handlers.ts`, exposed as `ipc.probeProviders({ projectId?, force? })`. Renderer hook `useProviderProbes(projectId?)` fetches on mount + on window focus and exposes `{ probes, checking, refresh }`.

**User-disabled providers:** the `AICHEMIST_DISABLED_PROVIDERS` setting (comma-separated list of `PROVIDER_IDS` values, edited in **Settings → Providers**) lets the user hide providers app-wide. The IPC handler reads it via `parseDisabledProviders(...)` and passes a `Set` to `probeAll(..., { disabled })`, which short-circuits the underlying probe and returns `{ ok: false, reason: "Disabled in settings" }`. All three gating UI surfaces pick it up automatically. Existing sessions keep working — sessions are provider-locked at creation, so disabling a provider only hides it from the new-session pickers.

**UX surfaces:**
- `SessionTabBar` chevron menu — disabled items show `(unavailable)` and a `title` tooltip with the reason.
- `EmptyStateNewSession` — radios for unavailable providers are disabled; initial selection skips disabled providers; "Create" button disabled when the selection isn't available.
- `ProjectSettingsSheet` Provider dropdown — unavailable options annotated `— unavailable`, disabled (unless currently selected so the user can keep editing), with an inline `<AlertCircle>` reason underneath.

`ModelPickerButton` is intentionally NOT gated — sessions are provider-locked at creation, so disabling models post-hoc would just orphan the user.

---

## AIchemist-managed MCP servers

VS Code-style editor-owned MCP config. AIchemist maintains its own MCP server list at `~/.aichemist/mcp.json` and injects it per-session into both Claude and Copilot SDK runs — without writing to the SDKs' own global config files (`~/.claude.json`, `~/.copilot/mcp-config.json`).

| Layer | Detail |
|---|---|
| Config file | `~/.aichemist/mcp.json` (scope id `aichemist-global` in `electron/mcp-config.ts`) |
| Loader / adapters | `electron/mcp/managed.ts` — `loadManagedMcpServers()`, `toClaudeMcpServers()`, `toCopilotMcpServers()`, `fingerprintManaged()` |
| Reserved name | `aichemist-tools` is the in-process approval-gated server. `loadManagedMcpServers()` strips it defensively; the Claude runner spreads `{...managed, "aichemist-tools": mcpServer}` so the literal key always wins. |
| Claude injection | `electron/agent/claude.ts` spreads managed servers into `query({ mcpServers })` before `aichemist-tools`. |
| Copilot injection | `electron/agent/copilot.ts` adds them to `SessionConfig.mcpServers`. `MCPServerConfig` typed import from `@github/copilot-sdk` is required for the adapter return type. |
| Copilot invalidation | `client.resumeSession()` does NOT honour an updated `mcpServers`. A stable fingerprint is stored in `provider_state.copilot.mcpFp` (via `providerSessionStore`); on each turn, an agent change OR fingerprint change forces a fresh `createSession`. |
| Codex injection | `electron/agent/codex.ts` builds `CodexOptions.config = { mcp_servers: toCodexMcpServers(...) }` per turn. Codex re-reads `--config` on every `codex exec` spawn, so no resume-invalidation fingerprint is needed. |
| Panel | `McpServersPanel` shows a violet "AIchemist" badge for `source === "aichemist"`. It keeps the per-session disable toggle + refresh and deep-links into the Settings hub (`openSettings({ scope: "app", id: "mcp" })`) for configuration. |
| Hub section | `McpServersSection` (Settings → MCP Servers) is the single MCP **config** editor (the old `McpConfigEditorDialog` was retired). Scope tabs (AIchemist default + Claude/Copilot scopes), form/JSON modes, add/edit/delete via `mcpReadConfig` / `mcpWriteConfig` / `mcpDeleteServer`, and per-row live health (connected / tool count / error) for the AIchemist scope via `mcpProbeManaged` with a force-refresh. |
| Health probing | `electron/agent/mcp-probe.ts` actively connects to each managed server (stdio/HTTP/SSE), runs `tools/list`, and surfaces `{ connected, tools, error }` on each row. Cached 30s by fingerprint of the unfiltered managed map; `force: true` (`MCP_PROBE_MANAGED` IPC, used by the refresh button) bypasses the cache. Stdio probes have a 4-parallel concurrency cap to avoid spawn storms. The SDK loader is injected via `_setSdkLoader` for tests — see `mcp-probe.test.ts`. |
| Per-session disable | Toggle in the panel persists names to `sessions.disabled_mcp_servers` via `MCP_TOGGLE_SESSION_SERVER` and `setDisabledMcpServers`. Both runners read the disabled set per turn and pass it via `loadManagedMcpServers({ excludeNames })`. Claude picks up the new map per-turn (no cache work needed). For Copilot, the disabled set is filtered BEFORE `fingerprintManaged()` so toggling naturally invalidates the cached SDK session. |
| No project-level managed scope | Intentional — projects should use the de-facto `.mcp.json` at the project root, which both SDKs already discover. |


### MCP Marketplace — bundled + optional live registry (#199)

Settings → MCP Servers → Marketplace lists the **bundled, hand-vetted catalog** (`marketplace-catalog.ts`, "Verified") and — only when the user opts in via the checkbox in the panel (`AICHEMIST_MCP_REGISTRY_ENABLED=true`, `isMcpRegistryEnabled()` in `settings.ts`) — **community servers** from the official registry (`registry.modelcontextprotocol.io`, "Community" badge, `MarketplaceEntry.source === "registry"`).

- `electron/mcp/marketplace-registry.ts` fetches `/v0/servers?version=latest` (up to 3 pages, 8 s timeout, 10 min in-memory TTL cache) and maps each server via `mapRegistryServer()`: npm → `npx -y pkg@ver`, pypi → `uvx pkg==ver` (stdio only), else a `streamable-http`/`sse` remote. Required/secret env vars, headers, and valueless required package args become `configFields` (`{{env_X}}`, `{{header_X}}`, `{{arg_N}}`) so the existing `buildServerEntry` substitution is unchanged. Unsupported shapes (oci/nuget, templated URLs) are skipped.
- **Fail-safe:** `fetchRegistryEntries()` never throws; `listMarketplace()` falls back to the bundled catalog and returns `registryError`, which the panel shows as a notice. Bundled ids win over same-id registry entries. `MCP_MARKETPLACE_LIST` now returns `{ entries, registryError? }` and takes optional `{ force }`.
- **Install** resolves entries main-side only (`resolveMarketplaceEntry`: bundled, then the fetched registry) — the renderer never supplies an entry definition. Install/uninstall IPC is otherwise unchanged. Test seam: `_setRegistryFetch`.

---

## Canvases

Full-stack work surfaces the agent and the user both operate on — a kanban board, a SQLite browser, a game — shared by the agent (via tools) and the user (via a UI in the right panel). Design doc: `notes/plans/2026-09-25-canvas-design.md`. Phases 1–3 are done (runtime spine, discovery + trust, `ctx.agent.send`, agent awareness + `create-canvas`).

| Concept | Detail |
|---|---|
| **Canvas definition** | A folder: `canvas.json` (manifest) + `server.mjs` (SDK-based server module) + `ui/` (iframe UI). Discovered by `electron/canvas/discovery.ts` across three tiers, in priority order — **project** (`<projectPath>/.agents/canvases/`, untrusted until approved — see Trust below), **global** (`~/.aichemist/canvases/`, user-provided, trusted), **built-in** (`electron/canvas/builtin/`, shipped with the app, trusted as app code) — with same-name suppression among the two *runnable* tiers (global beats built-in) but never from project (an untrusted project-tier `canvas.json` must never hide a same-named runnable one). `electron/canvas/definitions.ts` owns actual path **resolution** (a separate, narrower concern than discovery's *listing*): `resolveCanvasServerPath`/`resolveCanvasUiDir` only ever look at global/built-in — a project-tier server path is resolved solely through `trust.ts`'s trust-gated wrapper (below); `resolveCanvasUiDir` additionally takes an optional `projectPath` to serve a project-tier `ui/` folder unconditionally (no trust needed — see Trust). |
| **Canvas instance** | A definition bound to a project with its own persisted JSON state (`electron/canvas/store.ts` — `canvases` / `session_canvases` / `canvas_trust` tables). Attaching an instance to a session (`setCanvasAttached`) is what exposes its tools to that session's agent. |
| **Canvas host** | The running process for one instance — an Electron `utilityProcess.fork()` (`electron/canvas/host-manager.ts`'s `CanvasHostManager`), isolated from main so a crash/hang in canvas code can't affect the app. Talks to main only over its own `MessagePort`, validated against `electron/canvas/host-protocol.ts`. |
| **Server SDK** | `@aichemist/canvas` (`electron/canvas/host/sdk.ts`) — `defineCanvas({ initialState, tools, onUiMessage })` + a re-exported `z` (zod). Resolved with **no install step**: a Node ESM loader hook (`host/loader-hook.ts`, registered via `module.register()` in `host/entry.ts`) maps the bare specifier to a real-ESM build (`scripts/build-canvas-sdk-esm.mjs` → `dist/canvas-sdk/sdk.mjs` — a CJS build can't satisfy the named `z` re-export via CJS/ESM interop, see that script's header). `dist/canvas-sdk/` is deliberately a **sibling** of `dist/main`, not a subdirectory of it — `electron-vite build`'s `outDir` (`dist/main`) gets emptied on every invocation, including the internal rebuild `electron-vite preview` (`bun run start`) runs before launching Electron, which used to silently delete a `host/sdk.mjs` written inside it by a step that only ran once, right after the first build (#225's review on PR #236). Run as part of both `bun run build` and `bun run dev` (electron-vite's watch mode never re-runs it on its own). |

**Agent tools — one loopback MCP endpoint for every provider.** `electron/canvas/mcp-endpoint.ts`'s `CanvasMcpEndpoint` runs a single streamable-HTTP MCP server on `127.0.0.1` (random port, per-launch bearer token). Each attached instance is reachable at `/canvas/<canvasId>/session/<sessionId>/mcp` and injected as a managed MCP server (`canvasMcpServersForSession()`, merged wherever a provider calls `loadManagedMcpServers()`) — so Claude, Copilot, Codex, Ollama, and OpenAI-compatible all get canvas tools through the same HTTP-entry adapters `electron/mcp/managed.ts` already has, no per-provider code. The endpoint itself enforces approval (`requiresApproval()`/`requestApproval()`, since e.g. Claude's `PreToolUse` hook passes `mcp__*` tools through unexamined) and scoping (bad token, or a canvas not attached to that session, is rejected before touching the host).

**UI — sandboxed iframe.** `aichemist-canvas://<canvasId>/` (`electron/canvas/protocol.ts`) serves a definition's `ui/` folder with `sandbox="allow-scripts"` and **no** `allow-same-origin` (opaque origin — no access to the host DOM/storage/`window.electronAPI`), plus a CSP with `connect-src 'none'` (the UI has no network; anything network-bound goes through the trusted server). The bridge (`src/components/session/CanvasFrame.tsx` ⇄ `aichemist-canvas-client.js`, served at a fixed path by the protocol) gives a canvas's UI `canvas.onState(fn)` / `canvas.onMessage(fn)` / `canvas.send(msg)` / `canvas.getState()`, plus the `ready` handshake and light/dark theme sync. `CanvasPanel` (the panel's "Canvas" tab) drives the instance picker, attach toggle, host status, and a debug log drawer; `useCanvasStore` mirrors `CANVAS_EVENT` pushes.

**State write rejection (#233).** `ctx.state.set`/`update` enforce the 1 MB cap (`CANVAS_STATE_MAX_BYTES`, now defined in `host-protocol.ts`, re-exported by `store.ts`) synchronously in the host runtime, throwing before the revision bumps or anything is sent. If main's `setCanvasState` still fails (row deleted, etc.), `host-manager.ts` replies `state.rejected { state, revision, epoch }` with the DB's authoritative value; the host rolls back and adopts the new `epoch`, which it stamps on later `state.changed` messages. Main drops any `state.changed` with an older epoch (writes already in flight, computed on the rejected value).

**Server → agent (`ctx.agent.send`, #228).** `electron/canvas/agent-bridge.ts`'s `AgentBridge.send()` is wired into `CanvasHostManager` via the `agentSend` option. The host's `agent.send` carries a `requestId`; main replies `agent.send.result { ok, error? }` so a refusal rejects the canvas's `await ctx.agent.send()`. Target = the given attached session, or the sole attached one. It persists a user message with `messages.source = "canvas:<definition>"` (pushed to the renderer as `SESSION_MESSAGE`; `TimelinePanel` shows a canvas badge; the payload carries `queued: true` when behind a running turn so it gets the Queued badge, and `commitMessage` only clears `streamingText` for assistant messages so a mid-turn canvas message can't wipe the live reply), then `enqueueTurn()`s it with an `onSettled` callback. Refused: unattached/ambiguous target, a session with a pending approval (`hasPendingApproval()` in `approval.ts`), a previous send still in flight (10 min safety expiry), or >5 sends/min per instance.

**Agent awareness & authoring (#229).** `buildCanvasSystemPromptAddendum()` (`mcp-endpoint.ts`) always appends a one-paragraph note (no tool cost) that canvases exist and points at the bundled guide `electron/canvas/skills/create-canvas/SKILL.md` (`createCanvasSkillPath()` in `definitions.ts`; shipped via `electron-builder.yml`); attached canvases are listed after it. `readSkillContent` in `electron/agent/skills.ts` also falls back to that file, so activating `create-canvas` by name injects it. **Auto-switch:** the endpoint pushes `CANVAS_EVENT { kind: "focus", sessionId }` on every canvas tool call; `useSessionEvents` calls `requestTabSwitch("canvas")` when `sessionId` is the active session. It also calls `useCanvasStore.requestCanvasSelection(canvasId)` (#245) — `CanvasPanel` adopts `focusedCanvasId` (selecting that instance, or holding it until the `list` refetch brings a just-created one in, then clears it). Policy: switch on **every** focus event (one per tool call), so a tool call on canvas A moves a panel showing B to A; the user isn't re-fought between calls. **`create_canvas_instance`** — a second, session-scoped route on the same endpoint (`/session/<sessionId>/canvas-manager/mcp`, managed-server name `CANVAS_MANAGER_SERVER_NAME` = `canvas-manager`, always injected by `canvasMcpServersForSession()`) exposes one tool that discovers the definition (`discoverCanvasDefinitions`, preferring a runnable tier over a same-named project one), asks the user for approval (`gate(null, …, "ask", { neverAllowlisted: true })` — session/project allowlists are ignored so an earlier "always allow" can never auto-approve it; unattended turns auto-deny), then `createCanvas` + `setCanvasAttached` and pushes `CANVAS_EVENT` `list` (→ `useCanvasStore.bumpCanvasList`, `CanvasPanel` refetches its picker) and `focus`. A project-tier definition is still untrusted until the user clicks "Trust and run"; the new instance's tools appear next turn. Copilot leaves the manager entry OUT of `mcpFp` (`computeCopilotMcpFingerprint()` in `copilot.ts`; it's injected for every session and its url/token change per launch — including it would reset every Copilot session on relaunch). A user `mcp.json` entry named `canvas-manager` is dropped (with a warning) by `loadManagedMcpServers()`'s reserved `canvas-` prefix. Built-ins: `kanban`, `checklist`, `markdown` (each `list.mjs`/`doc.mjs` reducers + `definition.mjs` factory + tests).

**Pop-out windows (#248).** `CanvasPanel`'s "Pop out" button calls `CANVAS_POP_OUT`; `electron/canvas/popout.ts`'s `CanvasPopoutManager` opens (or focuses) one `BrowserWindow` per instance, loading the same renderer bundle with `?canvasPopout=<id>&definition=…` which `src/main.tsx` routes to `CanvasPopout` (a bare `CanvasFrame` — same sandboxed iframe, protocol CSP, and `installCanvasFrameNavigationGuard` as the panel). All `CANVAS_EVENT` state/message/status/log/reload pushes from `main.ts` go through `canvasPopouts.broadcast()` (main window + every pop-out); `focus`/`list` events stay main-window-only. `electron/canvas/viewers.ts`'s `CanvasViewerTracker` ref-counts views per instance by `event.sender.id`, so `CANVAS_CLOSE` only calls `setPanelOpen(false)` when the *last* view (panel or pop-out) leaves, and a closing pop-out window releases its views via the manager's `onClosed`.

**Built-in: kanban** (`electron/canvas/builtin/kanban/`) — the worked example that proves the SDK end to end, dogfooding the exact path a user-authored canvas will use. `server.mjs` is two lines (`import { defineCanvas, z } from "@aichemist/canvas"` + `createKanbanDefinition(z)`); the actual reducer logic lives in `board.mjs` (pure, SDK-free — `createBoard`/`addCard`/`moveCard`/`updateCard`/`removeCard`/`findCard`) and `definition.mjs` (the shared `CanvasServerDefinition` factory), so `onUiMessage` and the tools apply the *same* state-transform functions — one reducer, not two copies of "how a card moves". Tools: `get_board`/`add_card`/`move_card` are `approval: "none"`; `update_card`/`remove_card` (mutate/delete existing data) default to `"ask"`. `ui/` is plain HTML/CSS/JS (no build step, matching the protocol's "unbundled files under `ui/`" contract) with native HTML5 drag-and-drop.

- **Why `definition.mjs` is split out of `server.mjs`:** the SDK's `@aichemist/canvas` bare specifier only resolves inside a real canvas host process (the loader hook needs a real ESM loader thread — same reason `loader-hook.ts` itself isn't unit-tested). `definition.mjs` takes `z` as a parameter instead of importing it from the SDK, so tests can build the exact same `CanvasServerDefinition` by importing real `zod` directly, with zero logic duplicated between what ships and what's tested.
- **Registering a new built-in:** add its name to `BUILTIN_DEFINITION_NAMES` in `electron/canvas/definitions.ts`, and ship its folder under `electron/canvas/builtin/<name>/`. Built-in canvas assets are plain, unbundled files (not compiled by electron-vite) — `electron-builder.yml`'s `files` list includes `electron/canvas/builtin/**` alongside `dist/main/**` so they ship at the same relative path inside the packaged app that `definitions.ts` resolves them from (computed relative to `__dirname`, which is `dist/main` at runtime — two directories below the app root in both dev and a packaged build, the same depth `electron/canvas` sits at under vitest).
- **`CANVAS_LIST_DEFINITIONS`** (`electron/ipc/canvas-handlers.ts`) wraps `discoverCanvasDefinitions(projectPath)` — all three tiers, plus any `canvas.json` that failed to read or validate (`errors`), surfaced in the Settings hub's Canvases section. `CanvasPanel`'s "New canvas…" picker reads the same result.

**Trust model (Phase 2, #227) — project-tier definitions only.** Built-in and global definitions are trusted unconditionally (app code / the user put it there); a project definition — shipped with a cloned repo, or written by the agent through `write_file` — must never start a host or expose tools until the user explicitly consents, and any later edit must re-prompt.

| Piece | Detail |
|---|---|
| **Content hash** | `electron/canvas/trust.ts`'s `computeCanvasContentHash(defDir)` hashes the definition's **entire folder**, recursively — not just the top-level `canvas.json`/`server.mjs`/`package.json` trio, which review on PR #238 found left every module `server.mjs` imports (the built-in kanban itself splits into `server.mjs` + `definition.mjs` + `board.mjs` — the normal shape, not an edge case) free to change with no re-prompt. Excludes only the `ui/` folder at the definition's root (never executes, see below) and any `node_modules` directory at any depth (dependency-managed, not authored code — see the `CANVAS_TRUST_GRANT` row for how a *pre-existing* one is handled instead). Each relative path is folded into the digest alongside its content, sorted, so a file appearing/disappearing anywhere in the tree changes the hash too. **Never follows a symlink** — a `Dirent`'s `isFile()`/`isDirectory()` are both false for one, so it silently dropped out of the hash entirely (round 2 of review on PR #238: a symlinked module, or `server.mjs` itself as a symlink, could change after approval with zero re-prompt, since it was never part of the hashed set to begin with). `hasSymlinksInDefinition(defDir)` scans the same hashed scope for any; `getProjectCanvasTrustStatus` surfaces one as `blockedReason` (never `trusted`, whatever a stale record's hash says) and `CANVAS_TRUST_GRANT` refuses outright, the same way a pre-existing `node_modules` is refused. |
| **Storage** | `canvas_trust` (`project_id, definition` → `content_hash, deps_hash, trusted_at`, #221; `deps_hash` added in migration v9, #227 review round 3) via `store.ts`'s `getCanvasTrust`/`setCanvasTrust`/`deleteCanvasTrust`. `trust.ts`'s `getProjectCanvasTrustStatus`/`isProjectCanvasTrusted` share `trustRecordMatchesDisk()`, which compares a definition's *current* content hash, dependency hash, AND symlink-freeness against the stored record — a mismatch on any of the three (a hashed file edited since trusting, a write into `node_modules`, or a symlink added since) reads as untrusted, forcing a re-prompt. The two functions must never disagree on this: `getProjectCanvasTrustStatus` drives the UI's trusted/not-trusted/unsupported badge, `isProjectCanvasTrusted` drives whether a host is actually allowed to spawn. |
| **Gated resolution — every spawn, not just the first** | `resolveTrustedCanvasServerPath(db, canvas, projectPath)` is the one function every host-starting caller uses instead of the bare `resolveCanvasServerPath`. Review on PR #238 found this was only ever consulted when a caller *started* a host (`CANVAS_OPEN`/`CANVAS_RESTART`, the MCP endpoint's `ensureHostRunning`) — a **dev-reload restart** (#226) or a **crash auto-restart** respawns straight from `CanvasHostManager`'s own stored `startOpts`, with no caller in the loop to gate it, so a trusted-then-revoked (or trusted-then-edited) project canvas kept respawning with un-approved code. Fixed by threading an optional `StartCanvasHostOptions.resolveServerPath` closure through: every production caller supplies `() => resolveTrustedCanvasServerPath(db, canvas, projectPath)`, and `CanvasHostManager`'s `spawnHost` calls it fresh before **every** spawn attempt, first one included. A `null` result refuses to spawn and (when a prior host record exists — the respawn cases) transitions it to a dedicated `"untrusted"` `CanvasHostStatus` rather than reusing `"stopped"`/`"crashed"`, since neither a crash nor an idle timeout actually happened. The option is additive — omitted, `spawnHost` just reuses the static `serverPath` on every respawn, so a caller/test with no trust concerns (global/built-in canvases) is unaffected. |
| **Import scope confined to the hashed scope** | Round 2 of review on PR #238: even with the fixes above, nothing stopped a trusted `server.mjs` from *importing* code the hash never covered — a module under its own `ui/` folder (excluded from the hash — it's for the sandboxed iframe, never meant to run in the host), or a bare specifier that Node's normal upward `node_modules` search resolved to a package installed for **the app itself**, outside the definition folder entirely (a project-tier canvas has no dependencies of its own until `bun install` runs one). Either way, the code that actually ran was no longer the code that got hashed and approved. Closed in the host process's loader hook, `electron/canvas/host/loader-hook.ts`: `entry.ts` calls `setDefinitionDirForHooks(dirname(serverPath))` then `registerHooks({ resolve })` — its `resolve()` hook lets Node resolve normally, then checks the *result* against `host/import-scope.ts`'s pure `isImportAllowed(resolvedPath, definitionDir)` — anywhere in the definition folder except `ui/` (which covers the canvas's own `node_modules` once installed, since that's just another subfolder) — throwing if it's outside that scope. `@aichemist/canvas` and `zod` short-circuit before that check (see the round-3 row below for why `zod` needed its own case rather than just being in an allowlist checked *after* `nextResolve`). Applied uniformly to every tier, not just project — global/built-in canvases are already fully trusted and shouldn't legitimately import from outside their own folder anyway, so there was no reason to plumb tier information into the host process just to skip it there. `loader-hook.ts` itself stays "not unit-tested" in the normal vitest suite (`registerHooks()` has process-wide, unregisterable effects — see the round-3 row); the actual decision logic lives in `import-scope.ts` specifically so it can be tested without one, same reasoning as `definition.mjs` being split out of `server.mjs` for the built-in kanban. |
| **CommonJS confinement + dependency-hash re-verification (round 3, PR #238)** | Round 3 of review found two more gaps. First: `module.register()` (round 2's mechanism) runs its hooks in a dedicated loader thread and only ever sees `import` — a canvas reaching CommonJS via `createRequire()` (relative *or* bare-specifier form), or even `process.getBuiltinModule("module").createRequire(...)`, loaded arbitrary files with zero checks, and `nextResolve()`'s importer-relative bare-specifier resolution meant a planted `<project>/node_modules/zod` loaded and ran despite the `@aichemist/canvas`/`zod` bypass. Fixed by switching to `module.registerHooks({ resolve })` — Node's **synchronous**, same-thread hook API (Node ≥ 22.15; Electron 44 bundles Node 24.21), which intercepts `require()` the same way it intercepts `import()` — and by giving `"zod"` its own case in `resolve()` that resolves via `createRequire(__filename).resolve("zod")` (anchored at the loader hook's own compiled location, `dist/main/host/`, which walks up into the *app's* `node_modules`) instead of delegating to `nextResolve()` (which resolves relative to the *importer* — the canvas's `server.mjs` — and so can be redirected by a project-planted package). `entry.ts` no longer needs `register()`'s by-URL `data` option to pass the definition dir across a thread boundary — `registerHooks()` runs in the same realm as the code that calls it, so `setDefinitionDirForHooks()` is just a direct function call. Second: the content hash's `node_modules` exclusion (see the Content hash row) meant nothing re-verified that folder *after* `bun install` populated it, so a later write into it (a `git pull` adding files, a manual edit) kept resolving as trusted forever even though the import-scope confinement treats it as in-scope, in-trust code. Closed by `computeCanvasDepsHash(defDir)` (`trust.ts`) — hashes the definition's own `node_modules/` right after install, stored as `canvas_trust.deps_hash`, and re-verified by `trustRecordMatchesDisk()` on every `isProjectCanvasTrusted` call alongside the content hash and the symlink check (which round 3 also folded into `isProjectCanvasTrusted` itself — previously only `getProjectCanvasTrustStatus` checked it, so the two could disagree). Because this runs on effectively every canvas-bearing turn, it does cost a full read of the dependency tree's contents each time by default — see the round-4 row below for how the two per-turn *listing* call sites avoid paying that cost on every turn. |
| **Recursion fix + per-turn deps-hash cost (round 4, PR #238)** | Round 4 tested the round-3 fixes against the **real Electron runtime** (the built `entry.js` in a real `utilityProcess`, under Electron 44's actual Node 24.21) rather than only the unit/subprocess tests, which had been spawning system `node`/`bun` (Node 22) — and found two problems the Node-22-based tests couldn't see. **Blocking regression:** resolving `"zod"` via `requireFromHere.resolve()` *from inside* the `resolve()` hook — as round 3 shipped it — recurses infinitely under Node 24, because `registerHooks()` there also intercepts `require.resolve()` calls made from within a hook: the call re-enters the same hook, forever, until `RangeError: Maximum call stack size exceeded`. Since the SDK's own `sdk.mjs` imports `zod`, this broke **every** canvas. Fixed by resolving `zod`'s entry file and package directory once, at module load — before `entry.ts` ever calls `registerHooks()` — into a `RESOLVED_ZOD` constant (mirroring how `ZOD_PACKAGE_DIR` was already computed at module load); the hook itself now only ever returns that precomputed value, so no resolution call happens while hooks are active. **Should-fix (performance):** `computeCanvasDepsHash` measured at ~240ms of synchronous main-thread work for a modest 3-dependency install (8.7k files) — too costly to run on the two per-turn *listing* call sites (`canvasMcpServersForSession`, the prompt addendum in `mcp-endpoint.ts`), which only decide what to advertise to the model this turn, not whether a host may actually start. `isProjectCanvasTrusted`/`resolveTrustedCanvasServerPath` gained an `opts.checkDeps` (default `true`); those two listing call sites pass `{ checkDeps: false }` to skip only the deps-hash read (content hash + symlink-freeness, both cheap, are still always checked) — safe because the real protection boundary, `resolveServerPath`'s spawn-time re-check in `CanvasHostManager`, always uses the full default and would refuse to start a canvas whose `node_modules` changed since trusting regardless of what a listing call decided. **Test-runtime fix:** `loader-hook.subprocess.test.ts` and `smoke-test-canvas-sdk.mjs` now spawn Electron's own bundled Node (`ELECTRON_RUN_AS_NODE=1` against the `electron` package's binary, resolved via `createRequire(...)("electron")`, which is just a path string) instead of system `node`/`bun` — this was the second canvas bug in a row invisible under the sandbox's Node 22, so the tests now run under the actual version the host runs on. Both were verified to reproduce the recursion crash with the pre-fix code and pass with the fix. **Scope note, per the reviewer's closing comment:** all of this — content hash, deps hash, symlink refusal, import-scope confinement — guards against the module graph *silently changing* after approval. It does not and cannot stop approved code from doing something dangerous with data it legitimately reads (e.g. `eval`-ing a value read from a file or network response) or from registering its own additional loader hook; that class of risk is accepted as inherent to running a canvas's server code at all, the same way it's inherent to running any local script. |
| **Preview while untrusted** | `resolveCanvasUiDir(definition, projectPath)` deliberately has **no** trust check — the `aichemist-canvas://` protocol (`protocol.ts`) can still serve a project-tier `ui/` folder into the panel so the user can see what they're agreeing to run. `CanvasPanel` always renders `CanvasFrame` once a definition resolves at all; `CanvasTrustPrompt` renders as a banner *above* it (never instead of it) whenever `CANVAS_TRUST_STATUS` reports `trusted: false` — the host simply never started, so the frame is inert (no tools, `sendUiMessage` no-ops). |
| **IPC** | `CANVAS_TRUST_STATUS` (manifest + dependency list + hash + trusted/trustedAt + `blockedReason`, or `null` for a non-project/invalid definition). `CANVAS_TRUST_GRANT` takes `{ projectId, definition, expectedContentHash }` — the hash the renderer displayed from an earlier `CANVAS_TRUST_STATUS` call — and: (1) a TOCTOU guard rejects with `conflict` if the current on-disk hash no longer matches it (review on PR #238: without this, a grant hashed *whatever was on disk at click time*, which could differ from what the user actually reviewed); (2) refuses with `invalid_input` if the definition contains a symlink, or a `node_modules` already sits in it *before* any install runs — neither is part of the content hash (see above), so either would let unreviewed code run with no re-prompt ever possible; (3) only then runs `installCanvasDependencies` (`bun install`, a no-op without a `package.json`) and records trust via `trustProjectCanvas` **after** install completes, hashing the resulting on-disk state (including any lockfile `bun install` itself just created) — hashing *before* install, the original order, meant the fresh grant was immediately invalidated by the lockfile appearing (review on PR #238: approve, install, then refuse to start — forcing a second approval of the same content). `CANVAS_TRUST_REVOKE` deletes the trust record via `revokeProjectCanvasTrust` **and** stops every running host for that project+definition. Handlers in `canvas-handlers.ts`; test seam `_setCanvasInstallSpawnForTests` injects a fake `spawn` for the install step (its errors also translate a missing-`bun`/`ENOENT` spawn failure into "bun is required…" copy rather than a raw OS error). |
| **UI surfaces** | `CanvasTrustPrompt` (`src/components/session/CanvasTrustPrompt.tsx`) is the per-session grant flow (manifest, server path, dependencies, and the manifest's `permissions` labelled "not enforced"), sends back the `contentHash` it displayed as `expectedContentHash`, and on a `conflict` refusal calls its `onStale` prop (wired to `CanvasPanel`'s trust-status refetch) rather than `onTrusted`, so the prompt re-renders against what's actually on disk instead of staying stale. When `CANVAS_TRUST_STATUS` reports a `blockedReason` (currently: a symlink), the prompt shows that instead of the manifest/dependency details and hides "Trust and run" entirely, since a grant would just be refused. The Settings hub's `CanvasesSection` shows a trusted / not-trusted / "unsupported" (blocked) badge + Revoke button per project-tier definition (`ProjectCanvasTrust`, one independently-cached `CANVAS_TRUST_STATUS` fetch per row). |

**Declared secrets (#249).** A manifest may declare `secrets: [{ name, description? }]` (env-var-shaped names; `PATH`/`NODE_*`/`ELECTRON_*`/`LD_*`/`DYLD_*`/`BUN_*`/etc. reserved). Values are supplied per definition (trust prompt for project tier, Settings → Canvases for any tier via `CanvasSecretsEditor`) and stored in `~/.aichemist/canvas-secrets.json` (0600; `electron/canvas/secrets.ts`), never in `canvases.state`/DB/events. Scope key is the definition name, or `project:<projectId>:<name>` for project tier so a cloned repo can't claim a same-named global canvas's secret. They're injected as env vars only into that definition's host via `StartCanvasHostOptions.resolveEnv` (re-evaluated on every spawn), on top of `buildHostEnv`, which still strips all undeclared provider keys. The renderer is write-only (`CANVAS_SECRETS_STATUS` returns set/unset). Adding a declared secret edits `canvas.json`, which is hashed, so project-tier trust re-prompts.

**Testing seams:**

| Seam | Where | Purpose |
|---|---|---|
| `_setCanvasesRootForTests(dir \| null)` | `electron/canvas/definitions.ts` | Override the global tier's root directory. |
| `_setBuiltinCanvasesRootForTests(dir \| null)` | `electron/canvas/definitions.ts` | Override the built-in tier's root directory (real kanban is left alone in most tests — only used to test tier-priority/fail-safety against a fake root). |
| `_setCanvasInstallSpawnForTests(fn \| null)` | `electron/canvas/trust.ts` | Inject a fake `spawn` for `installCanvasDependencies()` instead of running a real `bun install`. |
| `host/import-scope.ts`'s `isImportAllowed()` | `electron/canvas/host/import-scope.ts` | Not a test seam so much as the reason one wasn't needed: the import-scope confinement's actual decision logic is a pure, synchronous function with no loader dependency, so `import-scope.test.ts` calls it directly rather than needing to fake `loader-hook.ts`'s `resolve()` hook. |
| `loader-hook.ts`'s `setDefinitionDirForHooks()` + `resolve()` called directly | `electron/canvas/host/loader-hook.test.ts` | Round 3 (PR #238): now that `resolve()` is a plain synchronous function (not wired up via `module.register()`'s URL-based, separate-loader-thread registration), most of its behavior — the SDK/zod short-circuits, the import-scope check on `nextResolve()`'s result — is unit-testable in-process with a fake `nextResolve`, no subprocess needed. |
| `loader-hook.subprocess.test.ts` — spawns Electron's own bundled Node | `electron/canvas/host/` | `module.registerHooks()` itself has process-wide, unregisterable side effects — calling it inside the shared vitest worker would corrupt every other test's module loading in that process. The handful of behaviors that only manifest through Node's *real* require/import machinery (the `createRequire()`/`process.getBuiltinModule("module").createRequire()` escape attempts actually being blocked, a planted `<project>/node_modules/zod` actually being ignored in favor of the app's own copy, and — round 4 — the whole thing not recursing into a stack overflow when a canvas imports the real SDK) are covered by spawning a throwaway subprocess per test that calls `registerHooks()` for real against a fixture project directory. Spawns via `ELECTRON_RUN_AS_NODE=1` against the local `electron` package's binary (`createRequire(...)("electron")` — its main export is just the binary's path as a string), not system `node`/`bun`: round 4 found a recursion bug that only reproduced under Electron 44's actual Node (24.21) and was invisible under this sandbox's system Node (22), so testing under anything else can't be trusted to catch this class of regression. `scripts/smoke-test-canvas-sdk.mjs` (its harness split into `smoke-test-canvas-sdk-harness.mjs`) follows the same pattern for the same reason. |
| `CanvasHostManagerOptions.spawn` | `electron/canvas/host-manager.ts` | Inject a fake `CanvasHostProcessFactory` instead of a real `utilityProcess.fork()` — `vi.mock("electron", () => ({ utilityProcess: { fork: vi.fn() } }))` first (hoisted above imports), then a fake process factory that runs a *real* `createCanvasHostRuntime()` against a real `CanvasServerDefinition`, so tests exercise the manager ⇄ host round trip through the actual host message loop. `electron/canvas/builtin/kanban/kanban-e2e.test.ts` does exactly this against the shipped kanban definition (keyed by its real, resolved `server.mjs` path) — an agent tool call over the real HTTP `CanvasMcpEndpoint` all the way through the real host runtime, proving the loop `CanvasHostManagerOptions.hooks.onStateChanged` (the same hook `main.ts` wires to push `CANVAS_EVENT`) fires immediately, and that a UI message (`hostManager.sendUiMessage`) is visible on the next `get_board`. |
| `_setCodexFactoryForTests`-style pattern | n/a (documented for reference) | The same "fake the process boundary, run the real logic behind it" shape other providers already use — canvases follow it rather than inventing a new one. |

---

## Packaging, releases & auto-updates

Desktop installers are built with **electron-builder** (`electron-builder.yml`): `bun run dist:win` / `dist:mac` / `dist:linux` → `release/`. Native modules (`better-sqlite3`, `node-pty`) are recompiled per target platform/arch automatically by electron-builder's bundled `@electron/rebuild` step — cross-arch macOS (x64 + arm64) works on a single `macos-latest` runner; `asarUnpack: ["**/*.node"]` is required so the `.node` binaries stay unpacked and `dlopen`-able at runtime. `deb.compression` is pinned to `gz` (not the default `xz`) because `xz` via `fpm` is extremely slow in CI/sandboxed environments.

**Releases** are automated with [release-please](https://github.com/googleapis/release-please) (`.github/workflows/release-please.yml`, `release-type: node`): commits to `main` following Conventional Commits accumulate into a release PR that bumps `package.json` / `CHANGELOG.md`; merging it creates a **draft** GitHub Release (`release-please-config.json` → `draft: true`; version tracked in `.release-please-manifest.json`). That triggers a 3-OS build matrix (`windows-latest` / `macos-latest` / `ubuntu-latest`) that runs `electron-builder --publish always` — uploading straight to that draft (`releaseType: draft` in `electron-builder.yml`; the matrix checks out the release `sha` since a draft has no tag yet) rather than going through a separate upload-asset action, since electron-builder needs to own the asset naming/blockmap/`latest*.yml` generation for auto-update to work correctly. A final `publish` job (needs: all builds) runs `gh release edit --draft=false`, so the release only becomes visible to updaters once every installer and `latest*.yml` is uploaded; a failed build leaves an unpublished draft (issue #256). Because a draft has no tag until published, release-please opens the *next* release PR against a stale baseline (the whole history as unreleased) right after a release PR merges; a bare re-run wouldn't fix it (with no user-facing commits since the release it just skips and leaves the stale PR). So `publish` ends by closing any open `autorelease: pending` PR and then dispatching the workflow again (`workflow_dispatch`, `actions: write`), letting release-please recreate it from the tagged baseline when there are user-facing commits.

**Auto-updates** use `electron-updater` (`electron/updater.ts`), reading the `latest.yml` / `latest-mac.yml` / `latest-linux.yml` manifests electron-builder publishes next to the installers (`publish: { provider: github, owner, repo }` in `electron-builder.yml`).

- `initAutoUpdater(getMainWindow)` (called once in `main.ts`'s `whenReady`) wires `autoUpdater`'s events to a `latestStatus` module variable and pushes `UPDATE_STATUS` events to the renderer. `checkForUpdates()` is a no-op (`state: "not-available"`) when `!app.isPackaged` — electron-updater requires `app-update.yml`, which only exists in a packaged build, and would otherwise throw in `bun run dev`.
- `main.ts` fires one check ~10s after the window is created, then every `UPDATE_CHECK_INTERVAL_MS` (4h) in the background; both timers are cleared in `before-quit`. `autoUpdater.autoDownload = true` and `autoInstallOnAppQuit = true` — a downloaded update installs silently on the next natural quit even if the user never clicks "Restart & update".
- IPC: `UPDATE_CHECK` (manual check, returns the resulting `UpdateStatus`), `UPDATE_INSTALL` (`quitAndInstall()`), `UPDATE_GET_STATE` (`{ currentVersion, status }` — lets a late-mounted UI show the current state without waiting for the next push). Handlers in `electron/ipc/update-handlers.ts`.
- Renderer: `UpdateBanner` (mounted once in `AppShell`) is a floating toast that only renders for `"downloading"` / `"downloaded"` — silent for `"checking"` / `"not-available"` / `"error"` so a background-check hiccup never interrupts the user; those quieter states are visible instead in **Settings → Advanced → Software Updates** (`UpdatesSection.tsx`), which also has the manual "Check for updates" button and shows the running app version.
- Platform coverage: Windows (NSIS) and macOS (`.dmg`, using the `.zip` electron-updater actually reads) both auto-update. Linux only auto-updates via the AppImage target; the `.deb` has no update channel (electron-updater doesn't support Debian package self-update — reinstall manually).

---

## Known SDK Footguns

### Claude Code SDK — `allowedTools` vs `tools`

These two `Options` fields look similar but do completely different things:

| Field | Effect |
|---|---|
| `allowedTools: string[]` | **Auto-approves** the listed tools without an interactive permission prompt. Does **not** restrict availability. |
| `tools: string[]` | **Restricts** available built-in tools to exactly that list — and also blocks MCP tools from our custom server. |

**Never change `allowedTools` to `tools`** in `electron/agent/claude.ts`. Doing so silently prevents all MCP tool calls (write_file, execute_bash, web_fetch, delete_file), leaving the agent unable to do anything useful without showing any error to the user.

The correct pattern:
- Use `allowedTools` to suppress permission prompts for safe native tools (Read, Glob, LS, …).
- Leave `tools` unset so our MCP server tools remain accessible.
- Track file changes from native `Write`/`Edit` tool calls via the `pendingFileChanges` intercept in `claude.ts`, not by restricting native tools.

### Claude Code SDK — Streaming vs Extended Thinking

The Claude Agent SDK has a **known limitation**: enabling extended thinking (`thinking: { type: "enabled" }` or `maxThinkingTokens`) **disables all `StreamEvent` messages**. This means text streaming (real-time deltas) stops working entirely when thinking is enabled.

**Do NOT add a `thinking` option** to the `query()` call in `electron/agent/claude.ts`. It will silently break streaming text, making the UI appear frozen until the full response is ready.

The `Reasoning` component is wired up for **Copilot only**, which properly supports `assistant.reasoning_delta` streaming without any trade-offs.

### Claude Code SDK — `PreToolUse` hook for approval gating

Claude prefers its **native tools** (`Write`, `Edit`, `Bash`, `WebFetch`) over our custom MCP tools. These native tools bypass the MCP approval gate in `mcp-tools.ts`. The `PreToolUse` hook in `query()` options intercepts ALL native tool calls before execution — we check `requiresApproval()` and pause with `requestApproval()` when needed.

MCP tools (`mcp__aichemist-tools__*`) are explicitly skipped in the hook (they handle approval themselves). Read-only tools (`Read`, `Glob`, `LS`) always return `approve` immediately.

### Claude Code SDK — subagent `stream_event`s share the same loop

When Claude spawns a subagent (Task tool), the subagent's own `message_start`/`message_delta` `stream_event`s flow through the **same** `for await (const msg of queryStream)` loop as the top-level agent's — they're distinguished only by `msg.parent_tool_use_id` (`null` for the top-level agent, a tool-use id for a subagent turn).

**Usage tracking in `claude.ts` is guarded to `parent_tool_use_id === null`.** Without that guard, a subagent's `message_start`/`message_delta` would clobber the same `turnInputTokens`/`turnOutputTokens`/`turnCacheReadTokens`/`turnCacheCreationTokens` variables the top-level agent uses, silently corrupting (not just omitting) the recorded usage for turns that use subagents — whichever stream fires last wins, parent or subagent. This intentionally matches the SDK's own `result.usage` field, which likewise excludes subagent tokens. The subagent-inclusive `result.total_cost_usd` is read separately, only as the turn's provider-reported cost — see "Provider-reported usage" in the Spending section.

### Copilot SDK — `customAgents` vs `systemMessage`

`customAgents` in Copilot sessions are **sub-agent delegation configs** — the parent Copilot agent decides when to delegate to them based on inference. They are NOT a replacement for the session system prompt.

To make a user-selected agent's instructions the primary context, use `systemMessage: { mode: "replace", content: agentBody }` in the `createSession`/`resumeSession` config. When the agent changes between turns, the cached Copilot SDK session must be discarded so the next turn creates a fresh session with the new system message — `resumeSession` does not update the system message of an existing session. With `providerSessionStore`, this is just: skip the resume (`resumeId = null`) when `prior.agent` differs from the current agent, then `set(db, sessionId, "copilot", { sessionId, agent, mcpFp })` after creating the fresh session.

### Copilot SDK — Agent / MCP-fingerprint change detection

`copilot.ts` reads the prior Copilot SDK state for a session via `providerSessionStore.get(db, sessionId, "copilot")` — a single DB-backed blob (`{ sessionId, agent, mcpFp }`). Both sides of every comparison come from that same blob, so the old in-memory-map-vs-DB-column normalization footgun is gone. Still normalize `undefined`/`null` to `""` when comparing, since a stored slice may carry `null`:

```typescript
const prior = providerSessionStore.get(db, sessionId, "copilot") ?? {};
const normalizedAgent = agent ?? "";
let resumeId = prior.sessionId ?? null;
if (resumeId && ((prior.agent ?? "") !== normalizedAgent || (prior.mcpFp ?? "") !== normalizedMcpFp)) {
  resumeId = null; // stale systemMessage / mcpServers → force a fresh createSession
}
// …create or resume…
providerSessionStore.set(db, sessionId, "copilot", { sessionId: session.sessionId, agent: normalizedAgent || null, mcpFp: normalizedMcpFp || null });
```

**Known tradeoff: a Copilot session with an attached canvas resets on every app relaunch.** A canvas's managed-MCP entry (`electron/canvas/mcp-endpoint.ts`) embeds the loopback endpoint's per-launch **port** and bearer **token** in its `url`/`headers`, both of which change every time the app starts. Since that entry is folded into `managedMcpRaw` before `fingerprintManaged()` (see above), `mcpFp` therefore also changes on every relaunch — the first turn after a restart always sees `resumeId = null` and starts a fresh Copilot SDK session, losing that session's in-SDK conversation state (the AIchemist session and its message history in SQLite are unaffected; only Copilot's own internal state resets, the same way it already does on any agent/MCP config change). This is accepted as-is rather than fixed: the alternative (persist the port and token across restarts, try the old port first) trades away the per-launch-token hardening that's the whole point of the endpoint being loopback-only + freshly-keyed each run, for a continuity benefit that's already this rough for any other MCP/agent config change. Decided in the review on #223 (PR #234) — revisit only if this proves disruptive in practice.

### Tool call persistence — placeholder message pattern

Tool calls are stored in the `tool_calls` table with a `message_id NOT NULL` FK. The assistant message is created **before** `provider.run()` so tool calls have a valid FK to reference immediately:

```typescript
// runner.ts pattern
const placeholder = createPlaceholderMessage(db, { sessionId, agent });
// messageId threaded into provider params...
const text = await provider.run({ ...params, messageId: placeholder.id });
const toolCalls = loadToolCallsForMessage(db, placeholder.id);
if (text.trim() || toolCalls.length > 0) {
  updateMessageContent(db, placeholder.id, text);
} else {
  db.prepare("DELETE FROM messages WHERE id = ?").run(placeholder.id);
}
```

Each tool call goes through status transitions: `pending_approval` → `approved` / `rejected` → `complete` / `error`. `saveToolCall()` inserts at start; `updateToolCallStatus()` updates as it progresses.

### Interactive Questions — `ask_user` tool

Both Claude and Copilot expose an `ask_user` tool that pauses the agent and shows a `QuestionCard` in the UI.

**Flow:**
1. Agent calls `ask_user({ question, options?, placeholder? })`
2. `electron/agent/question.ts` stores a `Promise` resolve function keyed by `questionId` and emits `SESSION_QUESTION_REQUIRED`
3. `useSessionEvents` adds a `PendingQuestion` to `useSessionStore` with a `resolve` that calls `ipc.answerQuestion()`
4. `TimelinePanel` renders a `QuestionCard` per pending question
5. User submits → `resolve(answer)` → `ipc.answerQuestion(questionId, answer)` → `ipcMain` calls `resolveQuestion()` → Promise resolves → agent continues

**Claude:** registered as an MCP tool in `mcp-tools.ts`. The system prompt in `claude.ts` instructs Claude to use `ask_user` instead of the native `AskUserQuestion` CLI tool (which requires an interactive terminal TUI unavailable in Electron).

**Copilot:** registered via `defineTool` in `copilot.ts`. The system prompt instructs Copilot to use `ask_user` instead of asking questions in plain text, and to always supply `options` when there are distinct alternatives.

**Cleanup:** `clearPendingQuestions(sessionId)` is called on `SESSION_STATUS: "running"` (new turn) to discard orphaned cards.

### Non-interactive (unattended) turns — `nonInteractive`

Scheduled workflow runs (see `notes/plans/2026-06-21-workflow-scheduling-design.md`) execute with nobody watching, so the two interactive pause points must never hang on the 5-minute timeout. A `nonInteractive: boolean` is threaded through the turn params — `QueuedTurn` → `executeAgentTurn` → `runAgentTurn` → `AgentProviderParams` → every provider — and taps into the existing gates. As a safety net, `executeAgentTurn` forces `nonInteractive` true whenever **no window is attached** (`win === null`), since a headless turn has no renderer that could ever answer a prompt; a workflow's own `interactive` autonomy therefore only takes effect while a window is attached (a babysat reuse session or a focused "Run now").

- **`requestApproval(..., { nonInteractive })`** (`approval.ts`) and **`requestQuestion(..., { nonInteractive })`** (`question.ts`) take an immediate-resolve branch when `nonInteractive` is true: approvals deny (`false`), `ask_user` resolves `""` — no renderer emit, no timer. The flag is **additive**; interactive user turns omit it and keep today's behavior.
- The flag reaches the gates two ways: via `GatedToolContext.nonInteractive` (read in `runGatedTool`, so Ollama / OpenAI-compatible / Copilot custom tools + Claude's MCP tools are covered) and via direct `{ nonInteractive }` opts on the per-provider `requestApproval`/`requestQuestion` calls (Claude's `PreToolUse` hook, Copilot's `onPermissionRequest`, and each provider's `ask_user`). An unattended auto-deny surfaces a **distinct** message (`TOOL_DENIED_UNATTENDED_MESSAGE` in `tool-gate.ts`; the Claude hook's block reason) so a workflow transcript reads "denied automatically — not in allowlist" rather than the misleading interactive "Denied by user." The auto-deny / empty-`ask_user` warnings log the `sessionId` for run correlation.
- **Per-workflow autonomy** maps onto this: `interactive` leaves `nonInteractive` falsy (the run still pauses for approval); `autonomous` sets `nonInteractive` and pre-trusts tools through the *existing* `isProjectAllowed` + `approval_mode: "none"` mechanism — trusted tools never reach the gate, un-allowlisted ones deny immediately rather than prompting. No new approval mechanism was added.

### Workflows — scheduler + manual run

Workflows are saved, repeatable agent tasks (see `notes/plans/2026-06-21-workflow-scheduling-design.md`). CRUD lives in `electron/workflows.ts` (tables `workflows` / `workflow_runs`); the turn-execution core is `electron/agent/workflow-scheduler.ts`.

- **`runWorkflow(ctx, workflowId, trigger, hooks?)`** resolves/creates the target session per `session_strategy` (`fresh` → a new `createSession` per run; `reuse` → lazily create + persist `reuse_session_id`), writes a `workflow_runs` row (`running`), drives the turn through the shared headless entry point, and finalizes the run to `success` / `error` / `skipped` in a `finally`. It awaits the turn, so the caller (the `WORKFLOW_RUN_NOW` handler) gets the terminal run row back. It only *rejects* if the workflow id is unknown; a turn that throws is captured as an `error` run. The optional `hooks.onRunUpdated(run, workflow)` fires (fail-safe) on each state change — `running` then the terminal state.
- **Overlap policy:** the run is dispatched via `runTurnExclusive()` in `agent-turn-queue.ts`, which short-circuits to `{ skipped: true }` when `isSessionBusy()` (a turn running, queued, or paused). A busy (reuse) session records the fire as `skipped` rather than stacking. `fresh` workflows get a brand-new session each run, so they never skip.
- **Autonomy → nonInteractive:** `autonomous` sets `turn.nonInteractive = true`; `interactive` leaves it falsy (but `executeAgentTurn` still forces it true when no window is attached — see the unattended-turns section).
- **`WorkflowScheduler` class** (in `workflow-scheduler.ts`) is the **trigger manager** — it owns both the cron jobs and the file-watch watchers (see "Workflow triggers" below). Constructed in `main.ts` whenReady with `{ db, activeTurns, getMainWindow }`, (optionally) hooks, and an optional `{ fileWatchDebounceMs }` (tests use a short window); `start()` arms every enabled workflow that declares a `cron` **or** a `watch_path` after `registerAllHandlers()`, `stopAll()` runs on `before-quit`. `rearm(id)` stops the old triggers and re-arms from the current DB row (a disabled / trigger-cleared row ends up unarmed); `cancel(id)` stops a workflow's triggers; `delete(id)` cancels then removes rows; `runNow(id, trigger?)` runs with the scheduler's notify+push hooks. **Forward-only** — `croner` fires from now and file events only fire for changes made while watching; neither replays anything missed while the app was closed. A failing run never disarms its triggers. Default hooks push `WORKFLOW_RUN_UPDATED` to an open renderer and fire an OS `Notification` on terminal states (both fail-safe — a missing window/notification never breaks a run). `onJobsChanged(listener)` registers a single fail-safe listener fired whenever the armed set may have changed (`start` / `rearm` / `cancel`); `main.ts` uses it to keep the tray in sync, and `armedCount` (a workflow with both triggers counts once) is the live count of enabled scheduled workflows.
- **Workflow triggers** — a workflow may declare a `cron`, a `watch_path`, **both, or neither** (manual-only). `cron` arms a `croner` job; `watch_path` arms an `fs.watch(path, { recursive: true })` watcher whose change events are coalesced through a per-workflow debounce (`FILE_WATCH_DEBOUNCE_MS`, default 500 ms) before firing a run with `trigger: "file"`. File-triggered runs go through the same headless `runWorkflow` path as cron (so the same autonomy / overlap / notification plumbing applies). Arming is fail-safe: an unwatchable path (missing, permission denied, recursive-watch unsupported) is logged and skipped, never aborting the rest, and a delayed watcher `error` drops just that watcher. Because `armedCount` includes file-watch workflows, the tray / survive-window-close behavior covers them too.
- **Tray / survive window close:** `electron/tray.ts` (`TrayController`) owns an optional system-tray icon, present **only while `scheduler.armedCount > 0`** (≥1 enabled scheduled workflow). `refresh()` is idempotent — it creates the tray when the count rises above zero, tears it down when it returns to zero, and otherwise refreshes the tooltip + menu ("Open AIchemist" / count label / "Quit AIchemist"). The left-click → reopen handler is attached off macOS only (macOS shows the context menu on click by convention). `main.ts` wires `scheduler.onJobsChanged(() => tray.refresh())`. The non-darwin `window-all-closed` handler no longer quits unconditionally: it keeps the app alive (tray-only, scheduler still firing) when `armedCount > 0` **and `tray.isActive()`** — gating on the tray actually existing means a failed tray creation falls back to quitting rather than stranding a windowless process with no reopen/quit handle; otherwise it quits as before. An `isQuitting` flag (set by the tray "Quit" action and `before-quit`) forces a real quit through. The tray icon is an embedded base64 PNG (no main-process asset pipeline). `onJobsChanged` fires **once per high-level scheduler op** (the low-level `stopJob` is silent; `start`/`rearm`/`cancel` emit a single notification after the armed set settles) so the tray never sees a transient count drop mid-`rearm`. Firing while the app is *fully closed* (OS-level launchd/Task Scheduler) remains out of scope.
- **IPC:** `WORKFLOW_LIST` (list workflows, optionally by project), `WORKFLOW_UPSERT` (create when no id / patch when id resolves — re-arms the scheduler), `WORKFLOW_RUN_NOW` (`trigger: "manual"`), `WORKFLOW_DELETE` (cancels the job, cascades runs), `WORKFLOW_LIST_RUNS` (run history), and the `WORKFLOW_RUN_UPDATED` push event. Handlers in `electron/ipc/workflow-handlers.ts` (registered with the scheduler instance). `WORKFLOW_UPSERT` has a zod validator in `validators.ts` whose `cron` field is checked with `isValidCron()` (croner) so an unparseable schedule is rejected at the boundary; its `watchPath` is only rejected when whitespace-only (existence isn't required at save time — the path may be created later, and the watcher arms fail-safe).
- **Cron** uses **`croner`** (zero-dep, TS-native, DST-aware). `validateCron()` / `isValidCron()` (in `electron/cron.ts`) parse with `{ paused: true }` so validating never arms a timer.

### Workflows — renderer view

The **Workflows** view (`src/components/workflows/`) is a full-screen surface toggled by `workflowsOpen` in `useProjectStore` (mutually exclusive with `settingsOpen`), opened from the `CalendarClock` button in `ProjectSidebar` and rendered by `AppShell`.

- **`WorkflowsView`** — left nav lists all workflows (enabled dot + trigger icons + project name): a `Clock` for cron, an `Eye` for a file `watch_path`, a `Hand` for manual-only (icons combine when a workflow has both). The right panel shows either the editor or a read-only detail (which surfaces the `watch_path` in a "File trigger" meta) with the run-history panel. Loads workflows via `ipc.workflowList()` and subscribes to `WORKFLOW_RUN_UPDATED` to live-update run history.
- **`WorkflowEditor`** — create/edit form (name, prompt, project, provider/model, agent, skills, cron, watch path, session strategy, autonomy, enabled). The cron field shows a live human-readable "next run" preview via `previewCron()` in `src/lib/cron.ts` (renderer-safe `croner`, mirrors `electron/cron.ts` validation); an invalid expression disables save. The watch-path field has a "Browse…" button backed by `ipc.openFolderDialog()`. `autonomy: "autonomous"` shows a prominent `role="alert"` warning — it is the app acting on the filesystem/shell with no human in the loop.
- **`WorkflowRunHistory`** — status/trigger/timing rows with a "Run now" button and a "Session" link into the run's session. Run-now resolves the new run row, then re-fetches history.
- **`useWorkflowStore`** (Zustand, not persisted — SQLite is the source of truth) caches `workflows` + `runsByWorkflow`; `applyRunUpdate(run)` merges a pushed run into an already-loaded history list (it no-ops for an un-cached workflow, which re-fetches on open).

### Session status persistence and crash recovery

`sessions.status` is persisted to SQLite (`idle` / `running` / `error`) via `updateSessionStatus()` called in `runner.ts` at each transition. On `app.whenReady()`, `recoverStaleSessionStatuses()` marks any session stuck in `"running"` as `"error"` — this handles crashes and force-quits where the normal idle/error transition never ran.

If you add a new IPC handler that starts an agent turn, always call `updateSessionStatus(db, sessionId, "running")` at the start and `"idle"` or `"error"` at the end so crash recovery works correctly.

### No synchronous child processes on the main process (issue #290)

Never use `spawnSync` / `execSync` / `execFileSync` in non-test `electron/` code — they block the whole main event loop (IPC, streaming, PTY output, scheduler). `implExecuteBash` (`tool-impls.ts`) uses async `spawn` with a 10 min timeout, a 1 MB per-stream output cap (truncated with a marker, real exit code kept), and kills the whole process tree on timeout/abort; `cancelSessionShells(sessionId)` aborts a session's running commands (called on session delete). Git helpers (`worktree.ts`, `GET_GIT_BRANCH`/`GET_GIT_DIFF`) use async `execFile`; `resolveClaudePath()` scans `PATH` in-process instead of shelling out to `which`.

### LIST_DIRECTORY — filtering and cap

The `LIST_DIRECTORY` IPC handler in `electron/ipc/fs-handlers.ts` applies two safeguards before returning entries:

1. **`IGNORED_DIR_NAMES`** — a `Set` of directory names (`node_modules`, `.git`, `dist`, `build`, `.next`, `coverage`, `.turbo`) that are filtered out before counting or returning.
2. **`MAX_DIR_ENTRIES = 500`** — if more than 500 entries remain after filtering, the list is truncated and `{ entries, truncated: true }` is returned. The caller (agent tool) should surface this to the model so it doesn't assume the listing is complete.

Always check the `truncated` flag in any code that consumes `LIST_DIRECTORY` results.

## Code Review Lessons

> Extracted from PR #23 (which introduced Ollama as a chat-only provider; Ollama has since become first-class — PR #31 added skills/agent support, so the chat-only gating described below no longer exists)

- When adding a provider to `ProjectSettingsSheet`, reset `model` to a provider-appropriate default whenever the provider field changes — never preserve the previous provider's model string in the new provider's config.
- Never hardcode an Ollama model name (e.g. `llama3.2`) — always resolve from `listModels()` at session/config creation time; no Ollama model is guaranteed to be installed.
- When a capability is provider-gated, gate via `effectiveProvider` (`session.provider ?? project.config.provider`), not just `session.provider` — legacy `null`-provider sessions inherit the project provider and must be caught.
- Apply provider gating on both sides of the IPC boundary — the `AGENT_SEND` handler in `electron/ipc/agent-handlers.ts`, not just the renderer hooks.
- Use `null` as the "not yet loaded" sentinel for the `skills` array; `[]` means "empty list" and blocks `ensureSkillsLoaded` from re-fetching after switching back to a supported provider.
- `defaultProjectConfig` and `ProjectConfigSchema.model` must stay in sync — Zod defaults are provider-agnostic, so apply provider-aware defaults post-parse in `parseProjectConfig`.
- When wiring a new provider into global settings (`AICHEMIST_DEFAULT_PROVIDER`), also wire it through to `defaultProjectConfig` and `addProject` in the same commit.
- Local error/loading state (`createError`, model caches, skills cache) must be cleared when its scoping context changes — add a `useEffect` keyed on `projectId`/`activeProjectId`/`sessionId` at the same time the state is introduced.
- New provider runtimes need focused unit tests for the full turn execution path (history, streaming deltas, model fallback, client construction) — probe/availability tests alone are not sufficient.
