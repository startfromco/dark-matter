import { Dialog } from "@base-ui/react/dialog";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Activity, Bot, GitBranch, type LucideIcon, SlidersHorizontal, X } from "lucide-react";
import { useCallback } from "react";
import { AgentsSettings } from "@/components/agents-settings";
import { GitHubSettings } from "@/components/github-settings";
import { navGroupTitle, navRow } from "@/components/nav-row";
import { OwnedFileProblems } from "@/components/owned-file-problems";
import { Page } from "@/components/page";
import { ActivitySettings } from "@/components/settings/activity-settings";
import { GeneralSettings } from "@/components/settings/general-settings";
import { Button } from "@/components/ui/button";
import type { ActivitySearch, ActivitySearchPatch } from "@/lib/activity";
import { tildify } from "@/lib/paths";
import {
  activitySearchLink,
  closeSettingsLink,
  type SettingsSection,
  settingsCloseDistance,
  settingsLink,
} from "@/lib/settings";
import { useTRPC } from "@/lib/trpc";
import { cn } from "@/lib/utils";

const sectionLabels: Record<SettingsSection, string> = {
  general: "General",
  agents: "Agents",
  github: "GitHub",
  activity: "Activity",
};

/** The rail, in two groups: Dark Matter's preferences, then its Activity Log. */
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
            <p className={navGroupTitle}>{group.title}</p>
            {group.sections.map(({ section, icon: Icon }) => (
              <Link
                key={section}
                {...settingsLink(section)}
                replace
                aria-current={section === current ? "page" : undefined}
                className={cn(
                  navRow,
                  "text-foreground/80 outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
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
 * goes back to the history entry it was opened over, so the page underneath
 * is just as it was and Back doesn't land on the same page again.
 */
export function SettingsDialog({
  section,
  activity,
}: {
  section?: SettingsSection | undefined;
  activity?: ActivitySearch | undefined;
}) {
  const navigate = useNavigate();
  const router = useRouter();
  const close = () => {
    const distance = settingsCloseDistance(router.state.location.state);
    if (distance) router.history.go(distance);
    else void navigate(closeSettingsLink);
  };
  const setActivity = useCallback((patch: ActivitySearchPatch) => navigate(activitySearchLink(patch)), [navigate]);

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
                  {/* The window's title, as a breadcrumb: Settings / <Section>. */}
                  <Dialog.Title
                    data-testid="settings-breadcrumb"
                    className="flex min-w-0 items-center gap-2 font-semibold text-heading"
                  >
                    <span className="text-muted-foreground">Settings</span>
                    <span aria-hidden className="font-normal text-muted-foreground/60">
                      /
                    </span>
                    <span className="truncate">{sectionLabels[section]}</span>
                  </Dialog.Title>
                  <Dialog.Close
                    render={<Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Close" />}
                  >
                    <X />
                  </Dialog.Close>
                </div>
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <Page className="min-h-0 flex-1">
                    <OwnedFileProblems />
                    {section === "general" && <GeneralSettings />}
                    {section === "agents" && <AgentsSettings />}
                    {section === "github" && <GitHubSettings />}
                    {section === "activity" && <ActivitySettings search={activity ?? {}} onSearch={setActivity} />}
                  </Page>
                </div>
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
