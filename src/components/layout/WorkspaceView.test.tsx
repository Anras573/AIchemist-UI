import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { useProjectStore } from "@/lib/store/useProjectStore";
import { useSessionStore } from "@/lib/store/useSessionStore";
import { useHiddenTabsStore } from "@/lib/store/useHiddenTabsStore";
import { CONTEXT_TABS, type ContextTab } from "@/lib/contextTabs";
import type { Project } from "@/types";
import { WorkspaceView } from "./WorkspaceView";

vi.mock("@/components/session/TimelinePanel", () => ({ TimelinePanel: () => null }));
vi.mock("@/components/layout/SplitPane", () => ({
  SplitPane: ({ right, rightCollapsed }: { right: React.ReactNode; rightCollapsed?: boolean }) =>
    rightCollapsed ? <div data-testid="collapsed" /> : <>{right}</>,
}));
vi.mock("@/components/session/ContextPanel", () => ({
  ContextPanel: ({
    activeTab,
    onAutoSwitch,
  }: {
    activeTab: string;
    onAutoSwitch: (tab: ContextTab) => void;
  }) => (
    <>
      <div data-testid="panel">{activeTab}</div>
      <button onClick={() => onAutoSwitch("terminal")}>run bash</button>
    </>
  ),
}));

const hide = (...hiddenTabs: ContextTab[]) => act(() => useHiddenTabsStore.setState({ hiddenTabs }));
const panel = () => screen.getByTestId("panel").textContent;

describe("WorkspaceView — hidden tabs", () => {
  beforeEach(() => {
    useHiddenTabsStore.setState({ hiddenTabs: [] });
    useSessionStore.setState({ tabSwitchRequest: null, activeSessionId: null });
    useProjectStore.setState({
      projects: [{ id: "p1", name: "P", path: "/tmp/p" } as Project],
      activeProjectId: "p1",
    });
  });

  it("opens on the first visible tab when Changes is hidden", () => {
    hide("changes");
    renderWithProviders(<WorkspaceView />);
    expect(panel()).toBe("files");
    expect(screen.queryByRole("button", { name: "Changes" })).not.toBeInTheDocument();
  });

  it("falls back when the open tab is hidden, and the fallback still toggles closed", () => {
    renderWithProviders(<WorkspaceView />);
    fireEvent.click(screen.getByRole("button", { name: "Memory" }));
    expect(panel()).toBe("memory");
    hide("memory");
    expect(panel()).toBe("changes");
    fireEvent.click(screen.getByRole("button", { name: "Changes" }));
    expect(screen.getByTestId("collapsed")).toBeInTheDocument();
  });

  it("closes the panel and removes the strip when every tab is hidden", () => {
    hide(...CONTEXT_TABS.map((tab) => tab.id));
    renderWithProviders(<WorkspaceView />);
    expect(screen.getByTestId("collapsed")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("ignores agent-driven switches to hidden tabs but consumes the request", () => {
    hide("canvas", "terminal");
    renderWithProviders(<WorkspaceView />);
    act(() => useSessionStore.getState().requestTabSwitch("canvas"));
    expect(panel()).toBe("changes");
    expect(useSessionStore.getState().tabSwitchRequest).toBeNull();
    fireEvent.click(screen.getByText("run bash"));
    expect(panel()).toBe("changes");
  });

  it("still follows agent-driven switches to visible tabs", () => {
    renderWithProviders(<WorkspaceView />);
    act(() => useSessionStore.getState().requestTabSwitch("canvas"));
    expect(panel()).toBe("canvas");
    fireEvent.click(screen.getByText("run bash"));
    expect(panel()).toBe("terminal");
  });

  it("shows GitHub only with a remote, and never when hidden", async () => {
    vi.mocked(window.electronAPI.githubGetPrContext).mockResolvedValue({ hasRemote: true } as never);
    renderWithProviders(<WorkspaceView />);
    expect(screen.queryByRole("button", { name: "GitHub" })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "GitHub" })).toBeInTheDocument();
    hide("github");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "GitHub" })).not.toBeInTheDocument()
    );
  });
});
