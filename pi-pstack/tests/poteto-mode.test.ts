import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { ROLE_BUCKETS, resolveRoleModel } from "../extensions/pstack/models.js";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as { files?: string[] };
const skillDir = join(root, "skills/poteto-mode");
const skill = readFileSync(join(skillDir, "SKILL.md"), "utf8");
const babysit = readFileSync(join(skillDir, "playbooks/babysit.md"), "utf8");

test("package files list excludes nested skill node_modules from release tarballs", () => {
  assert.ok(pkg.files?.includes("skills/"));
  assert.ok(pkg.files?.includes("!skills/**/node_modules/**"));
});

function section(body: string, heading: string): string {
  const start = body.indexOf(`## ${heading}\n`);
  assert.ok(start >= 0, `missing section ${heading}`);
  const end = body.indexOf("\n## ", start + 1);
  return body.slice(start, end < 0 ? undefined : end);
}

test("poteto-mode keeps portable frontmatter and resolvable bundled references", () => {
  assert.match(skill, /^---\nname: poteto-mode\ndescription: .+\ndisable-model-invocation: true\n---/);
  assert.ok(!skill.includes(["set", "tasks"].join("_")));
  assert.doesNotMatch(skill, /\bTask\b|subagent_type|AskQuestion|Cursor|cursor-team-kit|deslop/);
  const paths = [...skill.matchAll(/`((?:playbooks|references|\.\.\/\.\.\/extensions)\/[^`<>]+)`/g)];
  assert.ok(paths.length >= 4);
  for (const [, p] of paths) assert.ok(existsSync(join(skillDir, p!)), `missing ${p}`);
  assert.ok(existsSync(join(skillDir, "worker.md")), "missing worker.md");
  const principleHeadings = [...section(skill, "Principles").matchAll(/^- \*\*([^*]+?)\.?\*\*(?: \(\*\*(principle-[a-z-]+)\*\*\))?/gm)];
  assert.equal(principleHeadings.length, 24);
  for (const [, title, explicit] of principleHeadings) {
    const slug =
      explicit ??
      `principle-${title!
        .toLowerCase()
        .replace(/[^a-z0-9 -]/g, "")
        .trim()
        .replace(/\s+/g, "-")}`;
    assert.ok(existsSync(join(root, "skills", slug, "SKILL.md")), `missing ${slug}`);
  }
});

test("playbook paths resolve from the skill directory, never the package root", () => {
  assert.match(skill, /Resolve `playbooks\/`, `references\/`, and `scripts\/` paths relative to the directory containing this `SKILL\.md`, not the package root or working directory/);
  assert.match(skill, /`<skill-dir>\/playbooks\/investigation\.md`/);
  assert.ok(existsSync(join(skillDir, "playbooks/investigation.md")));
  assert.ok(!existsSync(join(root, "playbooks/investigation.md")));
});

test("playbook reference paths consistently use the skill directory", () => {
  let references = 0;
  for (const file of readdirSync(join(skillDir, "playbooks"))) {
    if (!file.endsWith(".md")) continue;
    const body = readFileSync(join(skillDir, "playbooks", file), "utf8");
    assert.doesNotMatch(body, /`\.\.\/(?:references|playbooks|scripts)\//, `${file} uses a playbook-relative base`);
    for (const [, path] of body.matchAll(/`(references\/[^`]+)`/g)) {
      assert.ok(existsSync(join(skillDir, path!)), `${file} references missing ${path}`);
      references++;
    }
  }
  assert.ok(references >= 1, "triage references must remain covered");
});

test("model guidance preserves resolver aliases and exact configured slugs", () => {
  const delegates = section(skill, "Subagents");
  assert.match(delegates, /At the role level, `inherit-parent` and `auto` are unset and fall through to the bucket/);
  assert.match(delegates, /Pass the exact resolved slug/);
  assert.match(delegates, /Leave suffix-free slugs unchanged/);
  assert.match(delegates, /Do not automatically adjust reasoning/);
  for (const role of ["feature", "refactoring", "bug-fix", "perf-issue", "hillclimb", "judgment-prose", "swarm-workers"]) {
    assert.ok(delegates.includes(`\`${role}\``), `missing ${role}`);
    assert.ok(Object.hasOwn(ROLE_BUCKETS, role));
  }
  for (const model of ["provider/code-model", "provider/code-model:high"]) {
    for (const alias of ["inherit-parent", "auto"]) {
      assert.equal(resolveRoleModel({ buckets: { code: model }, roles: { feature: alias } }, "feature"), model);
      assert.equal(resolveRoleModel({ roles: { feature: alias } }, "feature"), undefined);
    }
    assert.equal(resolveRoleModel({ buckets: { code: "provider/other" }, roles: { feature: model } }, "feature"), model);
  }
});

test("Autonomy distinguishes enabled guard from disabled interception", () => {
  const autonomy = section(skill, "Autonomy");
  assert.match(autonomy, /When enabled, always obtain explicit confirmation/);
  assert.match(autonomy, /blocks them in non-interactive mode/);
  assert.match(autonomy, /When `confirmExternalActions: false`/);
  assert.match(autonomy, /ordinary pushes, PR updates, and merges, proceed without asking/);
  assert.match(autonomy, /Still pause for irreversible writes: force-pushes to shared branches, deployments, data deletion, and customer messages/);
  assert.match(autonomy, /A full-autonomy grant does not disable the configured guard/);
  assert.match(autonomy, /Waiver fidelity/);
});

test("Babysit declares modes and passes --status-only in check mode", () => {
  assert.match(babysit, /`drive` loops to merge-ready/);
  assert.match(babysit, /`check` is one status pass and a report/);
  assert.match(babysit, /In `check` mode pass `--status-only`/);
});
