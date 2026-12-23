import { create } from "zustand";
import { persist } from "zustand/middleware";
import { ipc } from "@/lib/ipc";
import { parseHiddenTabs, serializeHiddenTabs, type ContextTab } from "@/lib/contextTabs";

interface HiddenTabsState {
  /** Right-panel tabs the user has turned off, app-wide. */
  hiddenTabs: ContextTab[];
  /** Sync from the `AICHEMIST_HIDDEN_TABS` setting (the source of truth). */
  load: () => Promise<void>;
  /** Apply immediately, then persist. Rolls back and rethrows if the write fails. */
  save: (hidden: ContextTab[]) => Promise<void>;
}

// Monotonic token per save, so a stale load/failure can't clobber a newer choice.
let saveSeq = 0;
// Last value known to be on disk — the rollback target when a write fails.
let lastPersisted: ContextTab[] | null = null;

/**
 * Persisted to localStorage only as a cache, so hidden tabs don't flash in at
 * startup before the settings file has been read.
 */
export const useHiddenTabsStore = create<HiddenTabsState>()(
  persist(
    (set, get) => ({
      hiddenTabs: [],

      load: async () => {
        const seq = saveSeq;
        try {
          const settings = await ipc.settingsRead();
          if (seq !== saveSeq) return;
          lastPersisted = parseHiddenTabs(settings.AICHEMIST_HIDDEN_TABS);
          set({ hiddenTabs: lastPersisted });
        } catch (err) {
          console.error("[useHiddenTabsStore] failed to load hidden tabs", err);
        }
      },

      save: async (hidden) => {
        const seq = ++saveSeq;
        lastPersisted ??= get().hiddenTabs;
        set({ hiddenTabs: hidden });
        try {
          await ipc.settingsWrite({ AICHEMIST_HIDDEN_TABS: serializeHiddenTabs(hidden) });
          lastPersisted = hidden;
        } catch (err) {
          if (seq === saveSeq) set({ hiddenTabs: lastPersisted });
          throw err;
        }
      },
    }),
    {
      name: "aichemist-hidden-tabs",
      partialize: (state) => ({ hiddenTabs: state.hiddenTabs }),
    }
  )
);
