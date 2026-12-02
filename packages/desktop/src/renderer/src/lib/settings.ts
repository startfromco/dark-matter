import { type ActivitySearch, parseActivitySearch } from "@/lib/activity";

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

const nonEmpty = (search: ActivitySearch | undefined) =>
  search && Object.keys(search).length > 0 ? search : undefined;

export const parseSettingsSearch = (search: Record<string, unknown>): SettingsSearch => {
  const settings = settingsSections.find((section) => section === search.settings);
  if (!settings) return {};
  const activity =
    settings === "activity" && typeof search.activity === "object" && search.activity !== null
      ? nonEmpty(parseActivitySearch(search.activity as Record<string, unknown>))
      : undefined;
  return activity ? { settings, activity } : { settings };
};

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
      activity: section === "activity" ? nonEmpty(activity) : undefined,
    }),
  }) as const;

/** Closes the Settings window, leaving the page underneath as it was. */
export const closeSettingsLink = {
  to: ".",
  search: ({ settings: _settings, activity: _activity, ...current }: Record<string, unknown>) => current,
} as const;
