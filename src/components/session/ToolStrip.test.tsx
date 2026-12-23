import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { ToolStrip } from "./ToolStrip";
import { renderWithProviders } from "@/test/utils/renderWithProviders";

describe("ToolStrip", () => {
  it("renders only the visible tabs, in canonical order", () => {
    renderWithProviders(
      <ToolStrip activeTab="changes" onSelect={vi.fn()} visibleTabs={["traces", "changes", "files"]} />
    );

    expect(screen.getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      "Changes",
      "Files",
      "Traces",
    ]);
  });

  it("renders nothing when no tabs are visible", () => {
    renderWithProviders(<ToolStrip activeTab={null} onSelect={vi.fn()} visibleTabs={[]} />);

    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("reports the clicked tab", () => {
    const onSelect = vi.fn();
    renderWithProviders(
      <ToolStrip activeTab="changes" onSelect={onSelect} visibleTabs={["changes", "files"]} />
    );

    fireEvent.click(screen.getByRole("button", { name: "Files" }));

    expect(onSelect).toHaveBeenCalledWith("files");
  });
});
