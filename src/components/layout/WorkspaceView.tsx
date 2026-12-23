import { useState, useCallback, useEffect, useMemo } from "react";
import { useShallow } from "zustand/react/shallow";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useSessionStore } from "@/lib/store/useSessionStore";
import { useAgentTurn } from "@/lib/hooks/useAgentTurn";
import { useIpc } from "@/lib/ipc";
import { SplitPane } from "@/components/layout/SplitPane";
import { TimelinePanel } from "@/components/session/TimelinePanel";
import { ContextPanel } from "@/components/session/ContextPanel";
import { ToolStrip } from "@/components/session/ToolStrip";
import { useHiddenTabsStore } from "@/lib/store/useHiddenTabsStore";
import { CONTEXT_TABS, type ContextTab } from "@/lib/contextTabs";
import type { Provider } from "@/types";

export function WorkspaceView() {
  const ipc = useIpc();
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const activeProject = useProjectStore((s) =>
    s.projects.find((p) => p.id === activeProjectId)
  );
  const activeSessionId = useSessionStore((s) => s.activeSessionId);
  const activeSession = useSessionStore((s) =>
    activeSessionId ? s.sessions[activeSessionId] : null
  );
  const tabSwitchRequest = useSessionStore((s) => s.tabSwitchRequest);
  const { clearTabSwitchRequest, addSession, setActiveSession } = useSessionStore(
    useShallow((s) => ({
      clearTabSwitchRequest: s.clearTabSwitchRequest,
      addSession: s.addSession,
      setActiveSession: s.setActiveSession,
    }))
  );
  const { sendMessage } = useAgentTurn();

  // null = panel closed; a tab value = panel open on that tab
  const [selectedTab, setSelectedTab] = useState<ContextTab | null>("changes");
  const [showGitHubTab, setShowGitHubTab] = useState(false);
  const hiddenTabs = useHiddenTabsStore((s) => s.hiddenTabs);
  const visibleTabs = useMemo(
    () =>
      CONTEXT_TABS.map((tab) => tab.id).filter(
        (id) => !hiddenTabs.includes(id) && (id !== "github" || showGitHubTab)
      ),
    [hiddenTabs, showGitHubTab]
  );
  // An open tab that's no longer available falls back to the first visible one
  // (or closes the panel when every tab is hidden). Derived during render so the
  // hidden tab never paints; the effect below then syncs the selection.
  const activeTab =
    selectedTab === null || visibleTabs.includes(selectedTab)
      ? selectedTab
      : (visibleTabs[0] ?? null);
  useEffect(() => {
    setSelectedTab(activeTab);
  }, [activeTab]);

  const handleToolSelect = useCallback((tab: ContextTab) => {
    setSelectedTab((current) => (current === tab ? null : tab));
  }, []);

  // Agent-driven switches never reveal a tab the user turned off. Reads the store
  // directly so this stays referentially stable — ContextPanel's effect depends on it.
  const handleAutoSwitch = useCallback((tab: ContextTab) => {
    if (useHiddenTabsStore.getState().hiddenTabs.includes(tab)) return;
    setSelectedTab(tab);
  }, []);

  // Consume store-level tab switch requests (e.g. from file change events)
  useEffect(() => {
    if (tabSwitchRequest) {
      handleAutoSwitch(tabSwitchRequest as ContextTab);
      clearTabSwitchRequest();
    }
  }, [tabSwitchRequest, clearTabSwitchRequest, handleAutoSwitch]);

  const [createError, setCreateError] = useState<string | null>(null);
  useEffect(() => {
    setCreateError(null);
  }, [activeProjectId]);
  useEffect(() => {
    let cancelled = false;

    if (!activeProject?.path) {
      setShowGitHubTab(false);
      return;
    }

    void ipc.githubGetPrContext({ projectPath: activeSession?.workspace_path ?? activeProject.path })
      .then((context) => {
        if (cancelled) return;
        setShowGitHubTab(context.hasRemote);
      })
      .catch(() => {
        if (cancelled) return;
        setShowGitHubTab(false);
      });

    return () => {
      cancelled = true;
    };
  }, [ipc, activeProject?.path, activeSession?.workspace_path]);

  const handleNewSession = useCallback(async (providerOverride?: Provider, issueNumber?: number) => {
    if (!activeProjectId) return;
    setCreateError(null);
    try {
      const session = await ipc.createSession(activeProjectId, providerOverride, issueNumber);
      addSession(session);
      setActiveSession(session.id);
    } catch (err) {
      console.error("create_session failed:", err);
      setCreateError(err instanceof Error ? err.message : "Failed to create session");
    }
  }, [activeProjectId, addSession, setActiveSession, ipc]);

  if (!activeProject) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground gap-3">
        <p className="text-lg font-medium">No project open</p>
        <p className="text-sm">Add a project from the sidebar to get started.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Main content: chat | context panel | tool strip */}
      <div className="flex flex-1 overflow-hidden">
        <SplitPane
          left={<TimelinePanel onSendMessage={sendMessage} onNewSession={handleNewSession} createSessionError={createError} projectPath={activeProject?.path} />}
          right={
            <ContextPanel
              activeTab={activeTab ?? "changes"}
              onClose={() => setSelectedTab(null)}
              onAutoSwitch={handleAutoSwitch}
            />
          }
          rightCollapsed={activeTab === null}
        />
        <ToolStrip activeTab={activeTab} onSelect={handleToolSelect} visibleTabs={visibleTabs} />
      </div>
    </div>
  );
}
