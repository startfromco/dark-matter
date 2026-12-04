import assert from "node:assert/strict";
import { test } from "node:test";
import { nextVersion } from "./bump-version.mjs";

test("fix and perf bump the patch", () => {
  assert.equal(nextVersion("0.1.0", ["fix(core): x", "perf: y"]), "0.1.1");
});

test("feat bumps the minor and resets the patch", () => {
  assert.equal(nextVersion("0.1.3", ["fix: x", "feat(desktop): y"]), "0.2.0");
});

test("docs, chore, test and non-conventional commits release nothing", () => {
  assert.equal(nextVersion("0.1.0", ["docs: x", "chore: y", "test: z", "Merge branch 'a'"]), null);
});

test("a breaking change is a minor bump before 1.0", () => {
  assert.equal(nextVersion("0.4.2", ["feat!: x"]), "0.5.0");
  assert.equal(nextVersion("0.4.2", ["fix: x\n\nBREAKING CHANGE: y"]), "0.5.0");
});

test("a breaking change is a major bump from 1.0", () => {
  assert.equal(nextVersion("1.4.2", ["refactor(core)!: x"]), "2.0.0");
  assert.equal(nextVersion("1.4.2", ["feat: x\n\nBREAKING-CHANGE: y"]), "2.0.0");
});
