import {
  Files,
  Terminal,
  Blocks,
  Activity,
  GitCommitHorizontal,
  GitBranch,
  Server,
  Brain,
  Wallet,
  LayoutDashboard,
} from "lucide-react";

/**
 * Canonical list of right-panel tabs, in strip order. Drives the ToolStrip and
 * the show/hide toggles in Settings → Appearance, so a new tab only needs an
 * entry here (plus its panel in ContextPanel).
 */
export const CONTEXT_TABS = [
  { id: "changes", icon: GitCommitHorizontal, label: "Changes" },
  { id: "files", icon: Files, label: "Files" },
  { id: "terminal", icon: Terminal, label: "Terminal" },
  { id: "github", icon: GitBranch, label: "GitHub" },
  { id: "skills", icon: Blocks, label: "Skills" },
  { id: "mcp", icon: Server, label: "MCP" },
  { id: "memory", icon: Brain, label: "Memory" },
  { id: "canvas", icon: LayoutDashboard, label: "Canvas" },
  { id: "spending", icon: Wallet, label: "Spending" },
  { id: "traces", icon: Activity, label: "Traces" },
] as const;

export type ContextTab = (typeof CONTEXT_TABS)[number]["id"];

/** Parse the comma-separated `AICHEMIST_HIDDEN_TABS` value; unknown ids are ignored. */
export function parseHiddenTabs(raw: string | undefined): ContextTab[] {
  const ids = new Set((raw ?? "").split(",").map((part) => part.trim().toLowerCase()));
  return CONTEXT_TABS.filter((tab) => ids.has(tab.id)).map((tab) => tab.id);
}

/** Serialize hidden tabs in canonical (strip) order. */
export function serializeHiddenTabs(hidden: readonly ContextTab[]): string {
  return CONTEXT_TABS.filter((tab) => hidden.includes(tab.id)).map((tab) => tab.id).join(",");
}
