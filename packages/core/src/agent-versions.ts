import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import type { AgentId, AgentVersion } from "@dark-matter/contracts";
import { z } from "zod";
import type { Clock } from "./clock";
import { isExecutable } from "./fs-util";

/** Where an Agent's installed and latest versions come from. */
export interface AgentVersionSource {
  /** macOS app bundles, relative to `/` and `$HOME`, whose `Info.plist` gives the version; tried first. */
  apps?: readonly string[];
  /** CLI names run with `--version`, in order; the first that prints a version wins. */
  commands: readonly string[];
  /** The npm package it's published as, or Cursor's download API; null when there's no public source. */
  latest: { npm: string } | { cursor: true } | null;
}

/** How the core finds Agents' versions. Tests and e2e point every part at fakes. */
export interface AgentVersionOptions {
  /** Default: https://registry.npmjs.org. */
  npmRegistry?: string;
  /** Default: https://cursor.com. */
  cursorApi?: string;
  /** Folders searched for CLIs. Default: PATH plus the usual install folders (an app launched from the Dock has a short PATH). */
  binPath?: readonly string[];
}

export const agentVersionOptionsFrom = (env: {
  DARK_MATTER_NPM_REGISTRY?: string | undefined;
  DARK_MATTER_CURSOR_API?: string | undefined;
  DARK_MATTER_AGENT_BIN_PATH?: string | undefined;
}): AgentVersionOptions => ({
  ...(env.DARK_MATTER_NPM_REGISTRY && { npmRegistry: env.DARK_MATTER_NPM_REGISTRY }),
  ...(env.DARK_MATTER_CURSOR_API && { cursorApi: env.DARK_MATTER_CURSOR_API }),
  ...(env.DARK_MATTER_AGENT_BIN_PATH !== undefined && {
    binPath: env.DARK_MATTER_AGENT_BIN_PATH.split(delimiter).filter(Boolean),
  }),
});

const HOUR = 3_600_000;
/** A published version changes a few times a day at most. */
const LATEST_FOR = 6 * HOUR;
/** Offline or refused: try again soon, but not on every screen refresh. */
const FAILED_FOR = 10 * 60_000;

/** The first `1.2.3`-like version in a CLI's output or a plist value. */
export const parseVersion = (text: string): string | null =>
  /\d+\.\d+(?:\.\d+)?(?:-[0-9A-Za-z.-]+)?/.exec(text)?.[0] ?? null;

/** Positive when `a` is newer than `b`, by numeric parts; a pre-release sorts before its release. */
export const compareVersions = (a: string, b: string): number => {
  const parts = (version: string) => (version.split("-")[0] ?? "").split(".").map((part) => Number(part) || 0);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return Number(!a.includes("-")) - Number(!b.includes("-"));
};

const runVersion = (file: string, path: string): Promise<string> =>
  new Promise((resolve) => {
    execFile(
      file,
      ["--version"],
      { encoding: "utf8", timeout: 5000, env: { ...process.env, PATH: path } },
      (_error, stdout, stderr) => resolve(`${stdout}\n${stderr}`),
    );
  });

export interface AgentVersionsServiceOptions extends AgentVersionOptions {
  home: string;
  /** Where `/Applications` is read from; `/` outside tests. */
  systemRoot: string;
  clock: Clock;
  sources: readonly { id: AgentId; version: AgentVersionSource | null }[];
}

const NpmLatest = z.object({ version: z.string() });
const CursorDownload = z.object({ version: z.string() });

/**
 * Agents' installed and latest versions. Installed versions are read on every
 * call (they change when the person updates an Agent); latest versions are
 * cached for hours, failures for minutes, so the Agents screen never waits on
 * the network twice. Nothing here ever installs or updates an Agent.
 */
/** Strips trailing slashes without a backtracking regex on configured URLs. */
const withoutTrailingSlashes = (url: string): string => {
  let end = url.length;
  while (end > 0 && url[end - 1] === "/") end--;
  return url.slice(0, end);
};

export class AgentVersions {
  readonly #npm: string;
  readonly #cursor: string;
  readonly #binPath: readonly string[];
  readonly #latest = new Map<string, { at: number; ttl: number; version: string | null }>();
  readonly #inFlight = new Map<string, Promise<string | null>>();

  readonly #options: AgentVersionsServiceOptions;

  constructor(options: AgentVersionsServiceOptions) {
    this.#options = options;
    this.#npm = withoutTrailingSlashes(options.npmRegistry ?? "https://registry.npmjs.org");
    this.#cursor = withoutTrailingSlashes(options.cursorApi ?? "https://cursor.com");
    const { home } = options;
    this.#binPath = options.binPath ?? [
      ...(process.env.PATH ?? "").split(delimiter).filter(Boolean),
      join(home, ".local/bin"),
      join(home, ".claude/local"),
      join(home, ".opencode/bin"),
      join(home, ".bun/bin"),
      join(home, ".npm-global/bin"),
      join(home, ".volta/bin"),
      "/opt/homebrew/bin",
      "/usr/local/bin",
    ];
  }

  async list(): Promise<AgentVersion[]> {
    const withSource = this.#options.sources.filter(
      (agent): agent is { id: AgentId; version: AgentVersionSource } => agent.version !== null,
    );
    return Promise.all(
      withSource.map(async ({ id, version }) => {
        const [installed, latest] = await Promise.all([this.#installed(version), this.#latestOf(version)]);
        return {
          id,
          installed,
          latest,
          updateAvailable: installed !== null && latest !== null && compareVersions(latest, installed) > 0,
        };
      }),
    );
  }

  async #installed(source: AgentVersionSource): Promise<string | null> {
    for (const app of source.apps ?? []) {
      for (const root of [this.#options.systemRoot, this.#options.home]) {
        const plist = await readFile(join(root, app, "Contents/Info.plist"), "utf8").catch(() => "");
        const value = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]*)<\/string>/.exec(plist)?.[1];
        const version = value ? parseVersion(value) : null;
        if (version) return version;
      }
    }
    const path = this.#binPath.join(delimiter);
    for (const command of source.commands) {
      for (const dir of this.#binPath) {
        const file = join(dir, command);
        if (!(await isExecutable(file))) continue;
        const version = parseVersion(await runVersion(file, path));
        if (version) return version;
        // This command's first match on the path is the one the person runs; don't look further.
        break;
      }
    }
    return null;
  }

  #latestOf(source: AgentVersionSource): Promise<string | null> {
    const latest = source.latest;
    if (!latest) return Promise.resolve(null);
    const key = "npm" in latest ? `npm:${latest.npm}` : "cursor";
    const now = this.#options.clock.now().getTime();
    const cached = this.#latest.get(key);
    if (cached && now - cached.at < cached.ttl) return Promise.resolve(cached.version);
    let pending = this.#inFlight.get(key);
    if (!pending) {
      const url =
        "npm" in latest
          ? `${this.#npm}/${latest.npm.replaceAll("/", "%2F")}/latest`
          : `${this.#cursor}/api/download?platform=darwin-universal&releaseTrack=stable`;
      const schema = "npm" in latest ? NpmLatest : CursorDownload;
      pending = fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "dark-matter" },
        signal: AbortSignal.timeout(10_000),
      })
        .then(async (response) => (response.ok ? schema.safeParse(await response.json()) : null))
        .then((parsed) => (parsed?.success ? parsed.data.version : null))
        .catch(() => null)
        .then((version) => {
          this.#latest.set(key, { at: now, ttl: version ? LATEST_FOR : FAILED_FOR, version });
          return version;
        })
        .finally(() => this.#inFlight.delete(key));
      this.#inFlight.set(key, pending);
    }
    return pending;
  }
}
