import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { expect, type FixtureHome, test } from "./fixtures";

const width = async (window: Page, testId: string) => (await window.getByTestId(testId).boundingBox())?.width ?? 0;

const handleOf = (window: Page) => window.getByRole("separator", { name: "Resize sidebar" });

/** Drags the sidebar's edge `dx` pixels to the right (left when negative). */
const dragEdge = async (window: Page, dx: number) => {
  const box = await handleOf(window).boundingBox();
  if (!box) throw new Error("No resize handle");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await window.mouse.move(x, y);
  await window.mouse.down();
  await window.mouse.move(x + dx / 2, y);
  await window.mouse.move(x + dx, y);
  await window.mouse.up();
};

const savedSidebarWidth = (fixtureHome: FixtureHome) =>
  readFile(join(fixtureHome.libraryHome, "settings.json"), "utf8").then(
    (text) => JSON.parse(text).preferences?.sidebarWidth,
    () => undefined,
  );

test("dragging the sidebar edge resizes it between its limits, and double-click resets it", async ({ launchApp }) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  expect(await width(window, "sidebar")).toBe(256);
  const contentBefore = await width(window, "content-panel");

  await dragEdge(window, 60);
  await expect.poll(() => width(window, "sidebar")).toBe(316);
  // The content panel gives up exactly what the sidebar took.
  expect(await width(window, "content-panel")).toBe(contentBefore - 60);

  await dragEdge(window, 500);
  await expect.poll(() => width(window, "sidebar")).toBe(400);

  await dragEdge(window, -500);
  await expect.poll(() => width(window, "sidebar")).toBe(200);

  await handleOf(window).dblclick();
  await expect.poll(() => width(window, "sidebar")).toBe(256);
  expect(await width(window, "content-panel")).toBe(contentBefore);
});

test("the focused handle resizes from the keyboard and reports its width", async ({ launchApp, fixtureHome }) => {
  const app = await launchApp();
  const window = await app.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  const handle = handleOf(window);
  await expect(handle).toHaveAttribute("aria-orientation", "vertical");
  await expect(handle).toHaveAttribute("aria-valuemin", "200");
  await expect(handle).toHaveAttribute("aria-valuemax", "400");
  await expect(handle).toHaveAttribute("aria-valuenow", "256");

  await handle.focus();
  await window.keyboard.press("ArrowRight");
  await expect(handle).toHaveAttribute("aria-valuenow", "272");
  await expect.poll(() => width(window, "sidebar")).toBe(272);
  await expect.poll(() => savedSidebarWidth(fixtureHome)).toBe(272);

  await window.keyboard.press("ArrowLeft");
  await window.keyboard.press("ArrowLeft");
  await expect(handle).toHaveAttribute("aria-valuenow", "240");
  await expect.poll(() => width(window, "sidebar")).toBe(240);

  await window.keyboard.press("End");
  await expect(handle).toHaveAttribute("aria-valuenow", "400");
  await expect.poll(() => width(window, "sidebar")).toBe(400);

  await window.keyboard.press("Home");
  await expect(handle).toHaveAttribute("aria-valuenow", "200");
  await expect.poll(() => width(window, "sidebar")).toBe(200);
  await expect.poll(() => savedSidebarWidth(fixtureHome)).toBe(200);
});

test("the chosen width is saved and the next launch opens at it", async ({ launchApp, fixtureHome }) => {
  const first = await launchApp();
  let window = await first.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();

  await dragEdge(window, 80);
  await expect.poll(() => width(window, "sidebar")).toBe(336);
  await expect.poll(() => savedSidebarWidth(fixtureHome)).toBe(336);
  await first.close();

  const second = await launchApp();
  window = await second.firstWindow();
  await expect(window.getByTestId("library-empty")).toBeVisible();
  expect(await width(window, "sidebar")).toBe(336);
  await expect(handleOf(window)).toHaveAttribute("aria-valuenow", "336");
});

test.describe("with a width already in settings.json", () => {
  test.use({ preferences: { sidebarWidth: 320 } });

  test("opens at the saved width", async ({ launchApp }) => {
    const app = await launchApp();
    const window = await app.firstWindow();
    await expect(window.getByTestId("library-empty")).toBeVisible();
    expect(await width(window, "sidebar")).toBe(320);
  });
});
