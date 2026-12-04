#!/usr/bin/env node
// Bumps the version from Conventional Commits whenever `main` moves (run by
// .githooks/post-commit and post-merge). The latest `v*` tag is the current
// version; the commits since it decide the bump; a `chore(release): vX.Y.Z`
// commit and annotated tag record the result.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const RELEASE_SUBJECT = /^chore\(release\): v\d/;
const PACKAGES = ["packages/contracts", "packages/core", "packages/desktop"];

/** The next version after `current` for these full commit messages, or null when none warrants a release. */
export function nextVersion(current, messages) {
  let bump = 0; // 0 none, 1 patch, 2 minor, 3 major
  for (const message of messages) {
    const type = /^(\w+)(\([^)]*\))?(!)?:/.exec(message);
    if (!type) continue;
    if (type[3] || /^BREAKING[ -]CHANGE:/m.test(message)) bump = 3;
    else if (type[1] === "feat") bump = Math.max(bump, 2);
    else if (type[1] === "fix" || type[1] === "perf") bump = Math.max(bump, 1);
  }
  if (bump === 0) return null;
  const [major, minor, patch] = current.split(".").map(Number);
  // Before 1.0 a breaking change is a minor bump: 1.0.0 is cut by hand at MVP.
  if (bump === 3 && major === 0) bump = 2;
  if (bump === 3) return `${major + 1}.0.0`;
  if (bump === 2) return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

function run() {
  if (git("rev-parse", "--abbrev-ref", "HEAD") !== "main") return;
  const gitDir = git("rev-parse", "--git-dir");
  if (["rebase-merge", "rebase-apply", "CHERRY_PICK_HEAD"].some((p) => existsSync(`${gitDir}/${p}`))) return;
  if (RELEASE_SUBJECT.test(git("log", "-1", "--format=%s"))) return;

  const tag = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*");
  const messages = git("log", "--format=%B%x00", `${tag}..HEAD`)
    .split("\0")
    .map((m) => m.trim())
    .filter((m) => m && !RELEASE_SUBJECT.test(m));
  const version = nextVersion(tag.slice(1), messages);
  if (!version) return;

  for (const dir of PACKAGES) {
    const file = `${dir}/package.json`;
    writeFileSync(file, readFileSync(file, "utf8").replace(/"version": "[^"]*"/, `"version": "${version}"`));
  }
  git("add", ...PACKAGES.map((dir) => `${dir}/package.json`));
  git("commit", "--no-verify", "-m", `chore(release): v${version}`);
  git("tag", "-a", `v${version}`, "-m", `v${version}`);
  console.log(`bump-version: released v${version} (push with: git push --follow-tags)`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) run();
