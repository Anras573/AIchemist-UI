import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { useHiddenTabsStore } from "@/lib/store/useHiddenTabsStore";
import { CONTEXT_TABS } from "@/lib/contextTabs";
import { PanelTabsSection } from "./PanelTabsSection";

const write = () => vi.mocked(window.electronAPI.settingsWrite);

describe("PanelTabsSection", () => {
  beforeEach(async () => {
    vi.mocked(window.electronAPI.settingsRead).mockResolvedValue({} as never);
    write().mockReset().mockResolvedValue(undefined as never);
    await useHiddenTabsStore.getState().load();
  });

  it("shows one switch per tab, all on by default", () => {
    renderWithProviders(<PanelTabsSection />);
    const switches = screen.getAllByRole("switch");
    expect(switches).toHaveLength(CONTEXT_TABS.length);
    for (const s of switches) expect(s).toBeChecked();
  });

  it("persists the hidden set in canonical order and supports undo", async () => {
    renderWithProviders(<PanelTabsSection />);
    fireEvent.click(screen.getByRole("switch", { name: "Traces" }));
    fireEvent.click(screen.getByRole("switch", { name: "Memory" }));
    expect(write()).toHaveBeenLastCalledWith({ AICHEMIST_HIDDEN_TABS: "memory,traces" });

    fireEvent.click(await screen.findByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByRole("switch", { name: "Memory" })).toBeChecked());
  });

  it("reverts to the saved state when the write fails", async () => {
    write().mockRejectedValue(new Error("disk full"));
    renderWithProviders(<PanelTabsSection />);
    fireEvent.click(screen.getByRole("switch", { name: "Files" }));
    fireEvent.click(screen.getByRole("switch", { name: "Memory" }));
    expect(await screen.findByText("Save failed")).toBeInTheDocument();
    expect(useHiddenTabsStore.getState().hiddenTabs).toEqual([]);
  });

  it("loads hidden tabs from settings, ignoring unknown ids", async () => {
    vi.mocked(window.electronAPI.settingsRead).mockResolvedValue({
      AICHEMIST_HIDDEN_TABS: "bogus, Traces ,files",
    } as never);
    await useHiddenTabsStore.getState().load();
    expect(useHiddenTabsStore.getState().hiddenTabs).toEqual(["files", "traces"]);
  });
});
