import { chmod, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { describe, expect, onTestFinished, test } from "vitest";
import { compareVersions, parseVersion } from "../src/agent-versions";
import { bootCore, connect, fakeClock, tempHome } from "./harness";

/** A fake npm registry and Cursor download API: `GET /<pkg>/latest` and `GET /api/download`. */
const fakeReleases = async (npm: Record<string, string>, cursor: string | null) => {
  const requests: string[] = [];
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://fake");
    requests.push(url.pathname);
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (url.pathname === "/api/download") return cursor ? send(200, { version: cursor }) : send(500, {});
    const name = decodeURIComponent(url.pathname.replace(/^\/|\/latest$/g, ""));
    const version = npm[name];
    return version ? send(200, { name, version }) : send(404, { error: "Not found" });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => new Promise<void>((resolve) => server.close(() => resolve())));
  return { api: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, requests };
};

/** A fake Agent CLI that prints `output` for `--version`. */
const fakeCli = async (bin: string, name: string, output: string) => {
  const file = join(bin, name);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `#!/bin/sh\necho '${output}'\n`);
  await chmod(file, 0o755);
};

const setup = async (cursor: string | null = "3.2.0") => {
  const { home, libraryHome } = await tempHome();
  const bin = join(dirname(home), "bin");
  await mkdir(bin, { recursive: true });
  const releases = await fakeReleases(
    { "@anthropic-ai/claude-code": "2.1.40", "@openai/codex": "0.172.0", "opencode-ai": "1.19.6" },
    cursor,
  );
  const clock = fakeClock(new Date("2026-12-02T10:00:00Z"));
  const core = await bootCore(
    { HOME: home, DARK_MATTER_HOME: libraryHome },
    { clock, agentVersions: { npmRegistry: releases.api, cursorApi: releases.api, binPath: [bin] } },
  );
  const { trpc } = connect(core);
  return { home, bin, releases, clock, trpc, system: join(dirname(home), "system") };
};

describe("Agent versions", () => {
  test("each Agent's installed version from its CLI or app, the latest from npm or Cursor, and whether to update", async () => {
    const { bin, system, trpc } = await setup();
    await fakeCli(bin, "claude", "2.1.34 (Claude Code)");
    await fakeCli(bin, "codex", "codex-cli 0.172.0");
    const plist = join(system, "Applications/Cursor.app/Contents/Info.plist");
    await mkdir(dirname(plist), { recursive: true });
    await writeFile(plist, "<plist><dict><key>CFBundleShortVersionString</key>\n<string>3.1.9</string></dict></plist>");

    expect(await trpc.agents.versions.query()).toEqual([
      { id: "claude-code", installed: "2.1.34", latest: "2.1.40", updateAvailable: true },
      { id: "cursor", installed: "3.1.9", latest: "3.2.0", updateAvailable: true },
      // Not installed: the latest is still shown.
      { id: "opencode", installed: null, latest: "1.19.6", updateAvailable: false },
      { id: "codex", installed: "0.172.0", latest: "0.172.0", updateAvailable: false },
    ]);
  });

  test("latest versions are cached, failures included, and an unknown latest never claims an update", async () => {
    const { bin, releases, clock, trpc } = await setup(null);
    await fakeCli(bin, "cursor", "Error: No Cursor IDE installation found.");

    const first = await trpc.agents.versions.query();
    expect(first.find((agent) => agent.id === "cursor")).toEqual({
      id: "cursor",
      installed: null,
      latest: null,
      updateAvailable: false,
    });
    const asked = releases.requests.length;
    expect(asked).toBe(4);

    await trpc.agents.versions.query();
    expect(releases.requests).toHaveLength(asked);

    // Failures are retried after minutes; successes after hours.
    clock.set(new Date("2026-12-02T10:11:00Z"));
    await trpc.agents.versions.query();
    expect(releases.requests.slice(asked)).toEqual(["/api/download"]);
    clock.set(new Date("2026-12-02T16:01:00Z"));
    await trpc.agents.versions.query();
    expect(releases.requests).toHaveLength(asked + 5);
  });

  test("the installed version follows the CLI when the person updates it", async () => {
    const { bin, trpc } = await setup();
    await fakeCli(bin, "opencode", "opencode v1.19.5");
    expect((await trpc.agents.versions.query()).find((agent) => agent.id === "opencode")).toMatchObject({
      installed: "1.19.5",
      updateAvailable: true,
    });

    await fakeCli(bin, "opencode", "opencode v1.19.6");
    expect((await trpc.agents.versions.query()).find((agent) => agent.id === "opencode")).toMatchObject({
      installed: "1.19.6",
      updateAvailable: false,
    });
  });
});

describe("version text", () => {
  test("parses the first version in a CLI's output", () => {
    expect(parseVersion("2.1.34 (Claude Code)")).toBe("2.1.34");
    expect(parseVersion("codex-cli 0.172.0")).toBe("0.172.0");
    expect(parseVersion("opencode v2.4.3-beta.1")).toBe("2.4.3-beta.1");
    expect(parseVersion("Error: not installed")).toBeNull();
  });

  test("compares by numeric parts, a pre-release before its release", () => {
    expect(compareVersions("1.10.0", "1.9.9")).toBeGreaterThan(0);
    expect(compareVersions("2.0.0", "2.0.0")).toBe(0);
    expect(compareVersions("2.0.0-beta.1", "2.0.0")).toBeLessThan(0);
    expect(compareVersions("1.19.6", "2.4.3")).toBeLessThan(0);
  });
});
