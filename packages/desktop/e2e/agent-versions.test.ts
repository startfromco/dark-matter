import { chmod, mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect, test } from "./fixtures";

test("an installed Agent's card shows its version, and Unknown for a latest version it can't reach", async ({
  launchApp,
  fixtureHome,
}) => {
  await mkdir(join(fixtureHome.home, ".claude"), { recursive: true });
  // The fixture's Agent CLI folder (DARK_MATTER_AGENT_BIN_PATH), next to $HOME.
  const bin = join(dirname(fixtureHome.home), "bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "claude"), "#!/bin/sh\necho '2.1.34 (Claude Code)'\n");
  await chmod(join(bin, "claude"), 0o755);
  const window = await (await launchApp()).firstWindow();
  await window.getByRole("button", { name: "Scan now" }).click();
  await expect(window.getByTestId("core-status")).toContainText("Scanned");

  await window.getByTestId("sidebar").getByRole("link", { name: "Agents" }).click();
  const claude = window.getByTestId("agent-card").filter({ hasText: "Claude Code" });
  await expect(claude.getByTestId("agent-version")).toHaveText("2.1.34");
  // npm is unreachable in e2e, so no update is claimed.
  await expect(claude.getByTestId("agent-latest-version")).toHaveText("Unknown");
});
