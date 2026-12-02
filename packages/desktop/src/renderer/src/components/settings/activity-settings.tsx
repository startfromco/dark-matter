import type { ActivityRetention } from "@dark-matter/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { useEffect, useState } from "react";
import { ActivityTimeline, ExportActivityButton, useActivity } from "@/components/activity-view";
import { SettingsRow } from "@/components/settings/general-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  type ActivitySearch,
  actionLabel,
  activityClients,
  clientLabel,
  knownActions,
  toActivityFilter,
} from "@/lib/activity";
import { tildify } from "@/lib/paths";
import { useTRPC } from "@/lib/trpc";

/** A change to the filters; `undefined` clears one. */
export type SearchPatch = { [K in keyof ActivitySearch]?: ActivitySearch[K] | undefined };

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string | undefined;
  options: { value: string; label: string }[];
  onChange: (value: string | undefined) => void;
}) {
  return (
    <Select aria-label={label} value={value ?? ""} onChange={(event) => onChange(event.target.value || undefined)}>
      <option value="">{`Any ${label.toLowerCase()}`}</option>
      {/* A value from a link that isn't in the list still shows as chosen. */}
      {value && !options.some((option) => option.value === value) && <option value={value}>{value}</option>}
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </Select>
  );
}

/** The search field updates the URL as you type, after a short pause. */
function SearchField({ value, onChange }: { value: string; onChange: (value: string | undefined) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  useEffect(() => {
    if (draft === value) return;
    const timer = setTimeout(() => onChange(draft || undefined), 200);
    return () => clearTimeout(timer);
  }, [draft, value, onChange]);
  return (
    <Input
      type="search"
      aria-label="Search Activity"
      placeholder="Search actions, names, files, errors…"
      className="w-72"
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
    />
  );
}

function Filters({ search, set }: { search: ActivitySearch; set: (patch: SearchPatch) => void }) {
  const trpc = useTRPC();
  const skills = useQuery(trpc.library.list.queryOptions()).data?.skills ?? [];
  const projects = useQuery(trpc.project.list.queryOptions()).data ?? [];
  const filtered = Object.keys(search).length > 0;
  return (
    <div data-testid="activity-filters" className="flex flex-wrap items-center gap-2">
      <SearchField value={search.q ?? ""} onChange={(q) => set({ q })} />
      <FilterSelect
        label="Action"
        value={search.action}
        options={knownActions.map((action) => ({ value: action, label: actionLabel(action) }))}
        onChange={(action) => set({ action })}
      />
      <FilterSelect
        label="Client"
        value={search.client}
        options={activityClients.map((client) => ({ value: client, label: clientLabel(client) }))}
        onChange={(client) => set({ client: activityClients.find((known) => known === client) })}
      />
      <FilterSelect
        label="Skill"
        value={search.skill}
        options={skills.map((skill) => ({ value: skill.key, label: skill.key }))}
        onChange={(skill) => set({ skill })}
      />
      <FilterSelect
        label="Project"
        value={search.project}
        options={projects.map((project) => ({ value: project.path, label: tildify(project.path) }))}
        onChange={(project) => set({ project })}
      />
      <label className="flex h-8 items-center gap-2 px-1 text-body">
        <input
          type="checkbox"
          className="size-4 accent-primary"
          checked={search.failures ?? false}
          onChange={(event) => set({ failures: event.target.checked || undefined })}
        />
        Failures only
      </label>
      <label htmlFor="activity-from" className="flex items-center gap-1.5 text-muted-foreground text-meta">
        From
        <Input
          id="activity-from"
          type="date"
          aria-label="From"
          className="w-auto"
          value={search.from ?? ""}
          onChange={(event) => set({ from: event.target.value || undefined })}
        />
      </label>
      <label htmlFor="activity-to" className="flex items-center gap-1.5 text-muted-foreground text-meta">
        To
        <Input
          id="activity-to"
          type="date"
          aria-label="To"
          className="w-auto"
          value={search.to ?? ""}
          onChange={(event) => set({ to: event.target.value || undefined })}
        />
      </label>
      {filtered && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => set(Object.fromEntries(Object.keys(search).map((key) => [key, undefined])))}
        >
          Clear filters
        </Button>
      )}
    </div>
  );
}

const retentionOptions: { value: ActivityRetention; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 30, label: "30 days" },
  { value: 90, label: "90 days" },
  { value: 365, label: "365 days" },
  { value: "forever", label: "Forever" },
];

/** "Keep Activity for": saved the moment it changes, as Appearance is. */
function RetentionRow() {
  const trpc = useTRPC();
  const saved = useQuery(trpc.settings.get.queryOptions()).data?.preferences.activityRetention;
  const save = useMutation(trpc.settings.updatePreferences.mutationOptions());
  const retention = save.isPending ? save.variables.activityRetention : saved;
  if (retention === undefined) return null;
  return (
    <section className="rounded-xl border">
      <SettingsRow
        label="Keep Activity for"
        htmlFor="activity-retention"
        hint={save.error ? save.error.message : "Older Activity Log days are deleted."}
      >
        <Select
          id="activity-retention"
          className="w-32"
          value={String(retention)}
          onChange={(event) =>
            save.mutate({
              activityRetention: (event.target.value === "forever"
                ? "forever"
                : Number(event.target.value)) as ActivityRetention,
            })
          }
        >
          {retentionOptions.map((option) => (
            <option key={option.label} value={String(option.value)}>
              {option.label}
            </option>
          ))}
        </Select>
      </SettingsRow>
    </section>
  );
}

/**
 * Settings › Activity: the Activity Log's retention, then the whole timeline
 * with its filters and export. The filters are `search`, changed through `onSearch`.
 */
export function ActivitySettings({
  search,
  onSearch,
}: {
  search: ActivitySearch;
  onSearch: (patch: SearchPatch) => void;
}) {
  const filter = toActivityFilter(search);
  const activity = useActivity(filter);
  const entries = activity.data?.entries ?? [];
  const failures = entries.filter((entry) => entry.result === "error").length;
  const filtered = Object.keys(search).length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5">
      <RetentionRow />
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p data-testid="activity-summary" className="font-medium text-body">
            {`${entries.length} ${filtered ? "matching " : ""}${entries.length === 1 ? "entry" : "entries"} · ${plural(failures, "failure")}`}
          </p>
          <p className="text-muted-foreground text-meta">Everything Dark Matter did, and which client asked for it</p>
        </div>
        {entries.length > 0 && <ExportActivityButton filter={filter} name="dark-matter-activity" />}
      </div>
      <Filters search={search} set={onSearch} />
      {activity.isPending ? null : entries.length === 0 ? (
        <section
          data-testid="activity-empty"
          className="flex flex-col items-center gap-3 rounded-2xl bg-foreground/[0.025] px-6 py-16 text-center"
        >
          <div className="flex size-10 items-center justify-center rounded-full bg-muted">
            <History className="size-5 text-muted-foreground" />
          </div>
          <h2 className="font-semibold text-heading">{filtered ? "Nothing matches" : "No Activity yet"}</h2>
          <p className="max-w-sm text-muted-foreground text-body">
            {filtered ? "Try fewer filters." : "Every change Dark Matter makes is recorded here."}
          </p>
        </section>
      ) : (
        <ActivityTimeline entries={entries} className="min-h-40 flex-1" />
      )}
    </div>
  );
}
