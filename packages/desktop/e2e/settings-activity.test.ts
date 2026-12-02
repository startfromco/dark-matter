import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, savedSettings, test } from "./fixtures";

test("saves a preference from Settings › General and shows it in the Activity section", async ({
  launchApp,
  fixtureHome,
}) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();

  await window.getByTestId("sidebar").getByRole("link", { name: "Settings" }).click();
  const settings = window.getByRole("dialog", { name: "Settings" });
  await settings.getByLabel("Scheduled Scan time").fill("07:30");
  await settings.getByRole("button", { name: "Save" }).click();

  await expect.poll(() => savedSettings(fixtureHome)).toMatchObject({ preferences: { scheduledScanTime: "07:30" } });
  await expect(settings.getByRole("button", { name: "Save" })).toBeDisabled();

  await settings.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Activity" }).click();
  await expect(settings.getByTestId("activity-day").first()).toContainText("Today");
  const entry = settings.getByTestId("activity-entry").first();
  await expect(entry).toContainText("Saved preferences");
  await expect(entry).toContainText("app");

  // An entry about settings opens the window on General.
  await entry.getByTestId("activity-subject").click();
  await expect(settings.getByTestId("settings-breadcrumb")).toHaveText(/Settings\s*\/\s*General/);
});

test("Keep Activity for saves from the Activity section on its own", async ({ launchApp, fixtureHome }) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  await window.getByTestId("sidebar").getByRole("link", { name: "Settings" }).click();
  const settings = window.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Activity" }).click();

  await settings.getByLabel("Keep Activity for").selectOption({ label: "7 days" });
  await expect.poll(() => savedSettings(fixtureHome)).toMatchObject({ preferences: { activityRetention: 7 } });
  await expect(settings.getByLabel("Keep Activity for")).toHaveValue("7");
});

test("shows an invalid hand edit to settings.json in the window and discards it", async ({
  launchApp,
  fixtureHome,
}) => {
  const path = join(fixtureHome.libraryHome, "settings.json");
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  const gear = window.getByTestId("sidebar").getByRole("link", { name: "Settings" });

  await writeFile(path, '{ "preferences": { "scheduledScanTime": "noon" } }');
  // The gear's warning dot shows it before Settings is open.
  await expect(gear.getByTestId("settings-warning")).toBeVisible();
  await gear.click();
  const settings = window.getByRole("dialog", { name: "Settings" });

  // On every section, above its content.
  await settings.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Agents" }).click();
  const alert = settings.getByTestId("owned-file-problem");
  await expect(alert).toContainText("settings.json");
  await settings.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "General" }).click();
  await expect(alert).toContainText("scheduledScanTime");
  await expect(settings.getByRole("button", { name: "Save" })).toBeDisabled();

  await alert.getByRole("button", { name: "Discard my edit" }).click();

  await expect(alert).toBeHidden();
  await expect(gear.getByTestId("settings-warning")).toHaveCount(0);
  expect(await savedSettings(fixtureHome)).toMatchObject({ preferences: { scheduledScanTime: "09:00" } });
});
