import type { HistoryState } from "@tanstack/react-router";
import { type ActivitySearch, type ActivitySearchPatch, activitySearchParam } from "@/lib/activity";

/** The sections of the Settings window, in rail order. */
export const settingsSections = ["general", "agents", "github", "activity"] as const;
export type SettingsSection = (typeof settingsSections)[number];

/**
 * The root route's search: which Settings section is open over the current
 * page (none means the window is closed), and the Activity section's filters.
 * The filters sit in one `activity` param so they never collide with a page's
 * own search (skills.sh's `q`, GitHub import's `project`).
 */
export interface SettingsSearch {
  settings?: SettingsSection | undefined;
  activity?: ActivitySearch | undefined;
}

export const parseSettingsSearch = (search: Record<string, unknown>): SettingsSearch => {
  const settings = settingsSections.find((section) => section === search.settings);
  if (!settings) return {};
  const activity = settings === "activity" ? activitySearchParam(search.activity) : undefined;
  return activity ? { settings, activity } : { settings };
};

/** History state as the router hands it over, with the entry's index. */
type IndexedHistoryState = HistoryState & { __TSR_index: number };

/**
 * Where the window was opened from: the history index of the page under it.
 * Every move inside the window carries it along, so closing can go back to
 * that entry instead of leaving the window's entries behind for Back.
 */
const openedFrom = (state: HistoryState) => (state as { settingsOpenedFrom?: number }).settingsOpenedFrom;

/**
 * The one way to address the Settings window: a router link (or `navigate`
 * options) that opens it at `section` over the current page, with Activity's
 * filters when it opens on Activity.
 */
export const settingsLink = (section: SettingsSection, activity?: ActivitySearch) =>
  ({
    to: ".",
    search: (current: Record<string, unknown>) => ({
      ...current,
      settings: section,
      activity: section === "activity" ? activitySearchParam(activity) : undefined,
    }),
    state: (current: IndexedHistoryState) => ({
      ...current,
      settingsOpenedFrom: openedFrom(current) ?? current.__TSR_index,
    }),
  }) as const;

/** Changes the open Activity section's filters in place; `undefined` in `patch` clears one. */
export const activitySearchLink = (patch: ActivitySearchPatch) =>
  ({
    to: ".",
    search: (current: Record<string, unknown>) => ({
      ...current,
      activity: activitySearchParam({ ...(current.activity as ActivitySearch | undefined), ...patch }),
    }),
    state: true,
    replace: true,
  }) as const;

/**
 * How far back in history closing the window goes: to the page it was opened
 * over. `undefined` when it wasn't opened in-app (an old link's redirect), and
 * closing just drops the search params in place (`closeSettingsLink`).
 */
export const settingsCloseDistance = (state: IndexedHistoryState) => {
  const from = openedFrom(state);
  return from === undefined || from >= state.__TSR_index ? undefined : from - state.__TSR_index;
};

/** Closes the Settings window in place, leaving the page underneath as it was. */
export const closeSettingsLink = {
  to: ".",
  search: ({ settings: _settings, activity: _activity, ...current }: Record<string, unknown>) => current,
  replace: true,
} as const;
