import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { unknownModelKeys } from "../extensions/pstack/models.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const skills = join(root, "skills");

test("README models.json example uses only known roles and buckets", () => {
  const readme = readFileSync(join(root, "README.md"), "utf8");
  const example = /```json\n([\s\S]*?)\n```/.exec(readme);
  assert.ok(example, "README has a models.json example");
  assert.deepEqual(unknownModelKeys(JSON.parse(example[1]!)), []);
});

test("relative links in skill SKILL.md files resolve", () => {
  const broken: string[] = [];
  for (const name of readdirSync(skills)) {
    const file = join(skills, name, "SKILL.md");
    if (!existsSync(file)) continue;
    for (const [, target] of readFileSync(file, "utf8").matchAll(/\]\((\.\.?\/[^)#\s]+)/g))
      if (!existsSync(resolve(dirname(file), target!))) broken.push(`${name}: ${target}`);
  }
  assert.deepEqual(broken, []);
});

test("poteto-help gives Pi delegation and model-map instructions", () => {
  const help = readFileSync(join(skills, "poteto-help/SKILL.md"), "utf8");
  assert.doesNotMatch(help, /subagent_type|pstack-models\.mdc|pstack-models\.md/);
  assert.match(help, /pstack\/models\.json/);
  assert.match(help, /agent: "poteto-agent"/);
});
