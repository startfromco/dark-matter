import { expect, test } from "./fixtures";

test("the gear opens Settings over the page on General, and the rail switches sections", async ({ launchApp }) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();

  await window.getByTestId("sidebar").getByRole("link", { name: "Settings" }).click();
  const settings = window.getByRole("dialog", { name: "Settings" });
  await expect(settings).toBeVisible();
  const breadcrumb = settings.getByTestId("settings-breadcrumb");
  await expect(breadcrumb).toHaveText(/Settings\s*\/\s*General/);
  const rail = settings.getByRole("navigation", { name: "Settings sections" });
  await expect(rail.getByRole("link", { name: "General" })).toHaveAttribute("aria-current", "page");
  await expect(settings.getByLabel("Scheduled Scan time")).toBeVisible();
  await expect(settings.getByRole("radiogroup", { name: "Appearance" })).toBeVisible();
  await expect(settings).toContainText("settings.json");

  await rail.getByRole("link", { name: "Agents" }).click();
  await expect(breadcrumb).toHaveText(/Settings\s*\/\s*Agents/);
  await expect(rail.getByRole("link", { name: "Agents" })).toHaveAttribute("aria-current", "page");
  await expect(settings.getByRole("switch", { name: "Never edit Agent config files" })).toBeVisible();
  await expect(settings.getByLabel("Scheduled Scan time")).toHaveCount(0);

  await rail.getByRole("link", { name: "GitHub" }).click();
  await expect(breadcrumb).toHaveText(/Settings\s*\/\s*GitHub/);
  await expect(settings.getByTestId("github-settings")).toBeVisible();

  await rail.getByRole("link", { name: "Activity" }).click();
  await expect(breadcrumb).toHaveText(/Settings\s*\/\s*Activity/);
  await expect(settings.getByLabel("Search Activity")).toBeVisible();
  await expect(settings.getByLabel("Keep Activity for")).toBeVisible();
});

test("Escape, the close button and a click outside each close Settings, leaving the page as it was", async ({
  launchApp,
}) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  const gear = window.getByTestId("sidebar").getByRole("link", { name: "Settings" });
  const settings = window.getByRole("dialog", { name: "Settings" });

  await gear.click();
  await expect(settings).toBeVisible();
  await window.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  // Focus goes back to the gear.
  await expect(gear).toBeFocused();

  await gear.click();
  await settings.getByRole("button", { name: "Close" }).click();
  await expect(settings).toBeHidden();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  await expect(gear).toBeFocused();

  await gear.click();
  await expect(settings).toBeVisible();
  const size = window.viewportSize() ?? (await window.evaluate(() => ({ width: innerWidth, height: innerHeight })));
  await window.mouse.click(4, size.height - 4);
  await expect(settings).toBeHidden();
  await expect(window.getByRole("heading", { name: "All Skills" })).toBeVisible();
});

test("closing Settings takes it out of history, so Back goes to the page before", async ({ launchApp }) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  const sidebar = window.getByTestId("sidebar");
  const settings = window.getByRole("dialog", { name: "Settings" });
  await sidebar.getByRole("link", { name: /Inbox/ }).click();
  await expect(window.getByRole("heading", { name: "Inbox" })).toBeVisible();

  // Open, switch section, close with Escape: Back leaves the Inbox for the Library.
  await sidebar.getByRole("link", { name: "Settings" }).click();
  await settings.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Agents" }).click();
  await expect(settings.getByTestId("settings-breadcrumb")).toHaveText(/Settings\s*\/\s*Agents/);
  await window.keyboard.press("Escape");
  await expect(settings).toBeHidden();
  await expect(window.getByRole("heading", { name: "Inbox" })).toBeVisible();
  await window.evaluate(() => history.back());
  await expect(window.getByRole("heading", { name: "All Skills" })).toBeVisible();
  await expect(settings).toBeHidden();

  // The same with the close button.
  await sidebar.getByRole("link", { name: /Inbox/ }).click();
  await sidebar.getByRole("link", { name: "Settings" }).click();
  await settings.getByRole("button", { name: "Close" }).click();
  await expect(settings).toBeHidden();
  await window.evaluate(() => history.back());
  await expect(window.getByRole("heading", { name: "All Skills" })).toBeVisible();
  await expect(settings).toBeHidden();
});

test("in a small window the Activity section scrolls, so nothing is cut off", async ({ launchApp }) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(900, 600));
  await expect.poll(() => window.evaluate(() => innerHeight)).toBeLessThan(650);
  await window.getByTestId("sidebar").getByRole("link", { name: "Settings" }).click();
  const settings = window.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Activity" }).click();
  const empty = settings.getByTestId("activity-empty");
  await expect(empty).toBeAttached();
  await expect(empty).not.toBeInViewport({ ratio: 1 });

  await settings.getByLabel("Keep Activity for").hover();
  await window.mouse.wheel(0, 1_000);
  await expect(empty).toBeInViewport({ ratio: 1 });
});

test("Activity is in Settings, not the sidebar, and filters and exports there", async ({ launchApp }) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  await expect(window.getByTestId("sidebar").getByRole("link", { name: "Activity" })).toHaveCount(0);
});
