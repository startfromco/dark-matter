import { Dialog } from "@base-ui/react/dialog";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Activity, Bot, GitBranch, type LucideIcon, SlidersHorizontal, X } from "lucide-react";
import { useCallback } from "react";
import { AgentsSettings } from "@/components/agents-settings";
import { GitHubSettings } from "@/components/github-settings";
import { OwnedFileProblems } from "@/components/owned-file-problems";
import { ActivitySettings, type SearchPatch } from "@/components/settings/activity-settings";
import { GeneralSettings } from "@/components/settings/general-settings";
import { Button } from "@/components/ui/button";
import { type ActivitySearch, parseActivitySearch } from "@/lib/activity";
import { tildify } from "@/lib/paths";
import { closeSettingsLink, type SettingsSection, settingsLink } from "@/lib/settings";
import { useTRPC } from "@/lib/trpc";
import { cn } from "@/lib/utils";

const sectionLabels: Record<SettingsSection, string> = {
  general: "General",
  agents: "Agents",
  github: "GitHub",
  activity: "Activity",
};

/** The rail, in two groups: Dark Matter's preferences, then its own history. */
const railGroups: { title: string; sections: { section: SettingsSection; icon: LucideIcon }[] }[] = [
  {
    title: "Settings",
    sections: [
      { section: "general", icon: SlidersHorizontal },
      { section: "agents", icon: Bot },
      { section: "github", icon: GitBranch },
    ],
  },
  { title: "Activity", sections: [{ section: "activity", icon: Activity }] },
];

/** Up and Down move between the rail's sections, as Tab does. */
const moveFocus = (event: React.KeyboardEvent<HTMLElement>) => {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const links = [...event.currentTarget.querySelectorAll<HTMLAnchorElement>("a")];
  const at = links.indexOf(document.activeElement as HTMLAnchorElement);
  const next = links[(at + (event.key === "ArrowDown" ? 1 : links.length - 1)) % links.length];
  if (!next) return;
  event.preventDefault();
  next.focus();
};

function Rail({ current }: { current: SettingsSection }) {
  const trpc = useTRPC();
  const info = useQuery(trpc.core.info.queryOptions());
  return (
    <div className="flex w-56 shrink-0 flex-col border-r bg-muted/40 dark:bg-muted/20">
      <nav aria-label="Settings sections" onKeyDown={moveFocus} className="flex flex-col gap-5 overflow-y-auto p-3">
        {railGroups.map((group) => (
          <div key={group.title} className="flex flex-col gap-px">
            <p className="flex h-7 items-center px-2.5 font-medium text-meta text-muted-foreground">{group.title}</p>
            {group.sections.map(({ section, icon: Icon }) => (
              <Link
                key={section}
                {...settingsLink(section)}
                replace
                aria-current={section === current ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-3 rounded-[10px] px-2.5 font-medium text-body text-foreground/80 outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
                  section === current && "bg-muted text-foreground [&>svg]:text-primary",
                )}
              >
                <Icon className="size-4 shrink-0 text-muted-foreground" />
                {sectionLabels[section]}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      {info.data && (
        <p className="mt-auto break-all px-5 pt-3 pb-4 text-muted-foreground/80 text-micro">
          Saved in {tildify(info.data.libraryHome)}/settings.json
        </p>
      )}
    </div>
  );
}

/**
 * Settings and Activity in one window over the current page (#63), opened by
 * the root route's `settings` search param (see `settingsLink`). Closing it
 * drops the param, so the page underneath is just as it was.
 */
export function SettingsDialog({
  section,
  activity,
}: {
  section?: SettingsSection | undefined;
  activity?: ActivitySearch | undefined;
}) {
  const navigate = useNavigate();
  const close = () => void navigate({ ...closeSettingsLink, replace: true });
  const setActivity = useCallback(
    (patch: SearchPatch) =>
      navigate({
        to: ".",
        search: (current: Record<string, unknown>) => {
          const next = parseActivitySearch({ ...(current.activity as ActivitySearch | undefined), ...patch });
          return { ...current, activity: Object.keys(next).length > 0 ? next : undefined };
        },
        replace: true,
      }),
    [navigate],
  );

  return (
    <Dialog.Root open={section !== undefined} onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 bg-black/40" />
        <Dialog.Popup className="fixed inset-6 m-auto flex max-h-[56rem] max-w-6xl overflow-hidden rounded-2xl border bg-background text-foreground shadow-2xl outline-none">
          {section && (
            <>
              <Rail current={section} />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex h-13 shrink-0 items-center gap-3 border-b pr-3 pl-8">
                  <div data-testid="settings-breadcrumb" className="flex min-w-0 items-center gap-2 text-body">
                    <Dialog.Title className="font-normal text-body text-muted-foreground">Settings</Dialog.Title>
                    <span aria-hidden className="text-muted-foreground/60">
                      /
                    </span>
                    <span className="truncate font-medium">{sectionLabels[section]}</span>
                  </div>
                  <Dialog.Close
                    render={<Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Close" />}
                  >
                    <X />
                  </Dialog.Close>
                </div>
                <div
                  className={cn(
                    "flex min-h-0 flex-1 flex-col",
                    section === "activity" ? "overflow-hidden" : "overflow-y-auto",
                  )}
                >
                  <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col gap-8 px-10 py-8">
                    <OwnedFileProblems />
                    {section === "general" && <GeneralSettings />}
                    {section === "agents" && <AgentsSettings />}
                    {section === "github" && <GitHubSettings />}
                    {section === "activity" && <ActivitySettings search={activity ?? {}} onSearch={setActivity} />}
                  </div>
                </div>
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
