import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ActivityEntry } from "@dark-matter/contracts";
import { expect, test } from "./fixtures";

test("filters, searches, expands and exports Activity in Settings, and links to and from a Project and a Skill", async ({
  launchApp,
  fixtureHome,
}) => {
  const site = join(fixtureHome.home, "code", "site");
  await mkdir(site, { recursive: true });
  const docx = join(fixtureHome.libraryHome, "skills/local/docx");
  await mkdir(docx, { recursive: true });
  await writeFile(join(docx, "SKILL.md"), '---\nname: "docx"\ndescription: "Work with Word files"\n---\n');
  await writeFile(
    join(fixtureHome.libraryHome, "library-lock.json"),
    JSON.stringify({
      version: 1,
      skills: { "local/docx": { source: "local", sourceType: "local", computedHash: "0" } },
    }),
  );
  await mkdir(join(fixtureHome.libraryHome, "activity"), { recursive: true });
  await writeFile(
    join(fixtureHome.libraryHome, "projects.json"),
    JSON.stringify({ projects: { [site]: { agents: ["claude-code"] } } }),
  );
  const now = Date.now();
  const at = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  const entries: ActivityEntry[] = [
    {
      id: "add",
      time: at(30),
      client: "app",
      action: "project.onboard",
      subjects: [{ kind: "project", id: site }],
      result: "ok",
      filesWritten: ["~/.dark-matter/projects.json"],
    },
    {
      id: "conflict",
      time: at(20),
      client: "cli",
      action: "project.addSkills",
      subjects: [
        { kind: "project", id: site },
        { kind: "skill", id: "local/docx" },
      ],
      result: "error",
      error: { tag: "NameConflict", message: "Two Project Skills are both delivered as docx" },
      filesWritten: [],
    },
    {
      id: "ignore",
      time: at(10),
      client: "app",
      action: "inbox.ignore",
      subjects: [{ kind: "finding", id: "global-skill:~/.claude/skills/pdf" }],
      result: "ok",
      filesWritten: ["~/.dark-matter/settings.json"],
    },
  ];
  // One file per UTC day, as the core writes them.
  for (const entry of entries) {
    await writeFile(
      join(fixtureHome.libraryHome, "activity", `${entry.time.slice(0, 10)}.jsonl`),
      `${JSON.stringify(entry)}\n`,
      { flag: "a" },
    );
  }

  const app = await launchApp();
  const window = await app.firstWindow();
  // Activity isn't in the sidebar: ⌘K opens it in the Settings window. Wait for
  // the sidebar to render first, so ⌘K isn't pressed before the palette listens.
  const sidebar = window.getByTestId("sidebar");
  await expect(sidebar.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(sidebar.getByRole("link", { name: "Activity" })).toHaveCount(0);
  await window.keyboard.press("ControlOrMeta+k");
  const palette = window.getByTestId("command-palette");
  await palette.getByRole("combobox").fill("Open Activity");
  await palette.getByRole("combobox").press("Enter");
  const settings = window.getByRole("dialog", { name: "Settings" });
  await expect(settings.getByTestId("settings-breadcrumb")).toHaveText(/Settings\s*\/\s*Activity/);
  const rows = settings.getByTestId("activity-entry");
  await expect(rows).toHaveCount(3);

  await window.getByLabel("Failures only").check();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Added Project Skills");
  await rows.first().getByRole("button", { name: "Show details" }).click();
  await expect(rows.first().getByTestId("activity-error")).toContainText("NameConflict");
  await expect(rows.first().getByTestId("activity-error")).toContainText("both delivered as docx");

  await window.getByRole("button", { name: "Clear filters" }).click();
  await expect(rows).toHaveCount(3);
  await window.getByLabel("Search Activity").fill("projects.json");
  await expect(rows).toHaveCount(1);
  await rows.first().getByRole("button", { name: "Show details" }).click();
  await expect(rows.first().getByTestId("activity-files")).toHaveText("~/.dark-matter/projects.json");

  // Export saves every entry matching the filters (the Save dialog is Electron's, so catch the file here).
  await window.evaluate(() => {
    const saved = window as unknown as { exported?: Promise<string> };
    URL.createObjectURL = (blob) => {
      saved.exported = (blob as Blob).text();
      return "blob:exported";
    };
    HTMLAnchorElement.prototype.click = () => {};
  });
  await settings.getByRole("button", { name: "Export JSON" }).click();
  const exported = await window.evaluate(async () => {
    const saved = window as unknown as { exported?: Promise<string> };
    while (!saved.exported) await new Promise((resolve) => setTimeout(resolve, 50));
    return JSON.parse(await saved.exported);
  });
  expect(exported.entries.map((entry: ActivityEntry) => entry.id)).toEqual(["add"]);

  // A Project entry closes the window and opens the Project.
  await rows.first().getByTestId("activity-subject").click();
  await expect(settings).toBeHidden();
  await expect(window.getByRole("heading", { name: "site" })).toBeVisible();
  const projectActivity = window.getByTestId("filtered-activity");
  await expect(projectActivity.getByTestId("activity-entry")).toHaveCount(2);
  await expect(projectActivity).not.toContainText("Ignored a finding");

  // Open in Activity opens the window on Activity, filtered to the Project.
  await projectActivity.getByRole("link", { name: "Open in Activity" }).click();
  await expect(settings.getByTestId("settings-breadcrumb")).toHaveText(/Settings\s*\/\s*Activity/);
  await expect(settings.getByLabel("Project")).toHaveValue(site);
  await expect(rows).toHaveCount(2);
  await window.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await expect(window.getByRole("heading", { name: "site" })).toBeVisible();
  // Focus goes back to the link that opened it.
  await expect(projectActivity.getByRole("link", { name: "Open in Activity" })).toBeFocused();

  // And from a Skill's Provenance tab, filtered to the Skill.
  await window.getByTestId("sidebar").getByRole("link", { name: "All Skills" }).click();
  await window.getByTestId("library-skill").click();
  await window.getByRole("tab", { name: "Provenance" }).click();
  await window.getByTestId("filtered-activity").getByRole("link", { name: "Open in Activity" }).click();
  await expect(settings.getByLabel("Skill")).toHaveValue("local/docx");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Added Project Skills");
});

test("an Activity entry about settings opens the Settings section it was about", async ({ launchApp, fixtureHome }) => {
  await mkdir(join(fixtureHome.libraryHome, "activity"), { recursive: true });
  const now = Date.now();
  const entry = (id: string, minutesAgo: number, action: string): ActivityEntry => ({
    id,
    time: new Date(now - minutesAgo * 60_000).toISOString(),
    client: "app",
    action,
    subjects: [{ kind: "settings", id }],
    result: "ok",
    filesWritten: [],
  });
  const entries = [
    entry("preferences", 40, "settings.updatePreferences"),
    entry("adoptPermissions", 30, "settings.setAdoptPermission"),
    entry("agentConfigGuard", 20, "settings.setAgentConfigGuard"),
    entry("github-pat", 10, "importer.setToken"),
  ];
  for (const each of entries) {
    await writeFile(
      join(fixtureHome.libraryHome, "activity", `${each.time.slice(0, 10)}.jsonl`),
      `${JSON.stringify(each)}\n`,
      { flag: "a" },
    );
  }

  const window = await (await launchApp()).firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  const settings = window.getByRole("dialog", { name: "Settings" });
  const breadcrumb = settings.getByTestId("settings-breadcrumb");
  const rail = settings.getByRole("navigation", { name: "Settings sections" });
  const sections = [
    ["preferences", "General"],
    ["adoptPermissions", "Agents"],
    ["agentConfigGuard", "Agents"],
    ["github-pat", "GitHub"],
  ] as const;
  for (const [id, section] of sections) {
    await window.getByTestId("sidebar").getByRole("link", { name: "Settings" }).click();
    await rail.getByRole("link", { name: "Activity" }).click();
    await settings.getByTestId("activity-subject").filter({ hasText: id }).click();
    await expect(breadcrumb).toHaveText(new RegExp(`Settings\\s*/\\s*${section}`));
    await window.keyboard.press("Escape");
    await expect(settings).toBeHidden();
  }
});
