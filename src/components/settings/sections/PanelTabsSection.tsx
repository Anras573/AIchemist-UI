import { useHiddenTabsStore } from "@/lib/store/useHiddenTabsStore";
import { useAutosave } from "@/lib/hooks/useAutosave";
import { CONTEXT_TABS, parseHiddenTabs, serializeHiddenTabs, type ContextTab } from "@/lib/contextTabs";
import { SettingsSection } from "@/components/settings/primitives/SettingsSection";
import { SettingField, SettingStatus } from "@/components/settings/primitives/SettingField";

const noop = () => {};

/** Settings → Appearance: one show/hide switch per right-panel tab. */
export function PanelTabsSection() {
  const hiddenTabs = useHiddenTabsStore((s) => s.hiddenTabs);
  const saveHiddenTabs = useHiddenTabsStore((s) => s.save);
  // Autosave tracks the serialized string so its undo comparison is by value.
  const autosave = useAutosave<string>((v) => saveHiddenTabs(parseHiddenTabs(v)), {
    initialValue: serializeHiddenTabs(hiddenTabs),
  });

  const toggle = (id: ContextTab, visible: boolean) => {
    const next = visible ? hiddenTabs.filter((tab) => tab !== id) : [...hiddenTabs, id];
    autosave.commit(serializeHiddenTabs(next), { immediate: true });
  };

  return (
    <SettingsSection
      title="Panel tabs"
      description="Choose which tabs appear on the right side of the workspace. Turning a tab off only hides it, and it stays hidden even when the agent would normally open it."
      action={
        <SettingStatus status={autosave.status} canUndo={autosave.canUndo} onUndo={autosave.undo} />
      }
    >
      {CONTEXT_TABS.map(({ id, label }) => (
        <SettingField
          key={id}
          variant="toggle"
          id={`panel-tab-${id}`}
          label={label}
          value={!hiddenTabs.includes(id)}
          onChange={(visible) => toggle(id, visible)}
          helper={id === "github" ? "Only shown when the project has a GitHub remote." : undefined}
          // One shared status in the section header instead of one per row.
          status="idle"
          canUndo={false}
          onUndo={noop}
        />
      ))}
    </SettingsSection>
  );
}
