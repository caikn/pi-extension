import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolvePstackAgentDir, type PstackHost } from "./config.js";

/**
 * Canonical pstack delegation buckets. Every role resolves to one of these,
 * and the `models.json` schema pins a model per bucket. This list is the single
 * source of truth; skills and the setup wizard must match it.
 */
export const BUCKETS = ["code", "judgment"] as const;
export type Bucket = (typeof BUCKETS)[number];

/**
 * Canonical pstack role to bucket table. Role tokens used at skill delegation
 * sites must match these keys character-for-character. Insertion order drives
 * the grouped injection text, so keep each bucket's roles contiguous.
 */
export const ROLE_BUCKETS: Record<string, Bucket> = {
  feature: "code",
  refactoring: "code",
  "bug-fix": "code",
  "perf-issue": "code",
  hillclimb: "code",
  "arena-runners": "code",
  "swarm-workers": "code",
  "why-investigators": "code",
  "how-explorer": "code",
  "architect-runners": "judgment",
  "cross-judge": "judgment",
  "reflect-judgment": "judgment",
  "reflect-tooling": "judgment",
  "interrogate-reviewers": "judgment",
  "why-synthesizer": "judgment",
  "how-explainer": "judgment",
};

/**
 * Roles that run a multi-model panel. Only these accept a list of slugs in
 * `roles`; a list on any other role is ignored. A panel should hold one model
 * per vendor family (Anthropic, OpenAI, Google).
 */
export const PANEL_ROLES = ["arena-runners", "cross-judge", "interrogate-reviewers"] as const;

function isPanelRole(role: string): boolean {
  return (PANEL_ROLES as readonly string[]).includes(role);
}

/** Parsed `models.json`. Both sections are optional and best-effort typed. */
export type ModelsMap = {
  buckets?: Record<string, unknown>;
  roles?: Record<string, unknown>;
};

/** Literal values that mean "inherit the parent model" and resolve to omit. */
const OMIT_ALIASES = new Set(["inherit-parent", "auto"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A slug, or undefined when the value is absent, blank, or an omit alias. */
function normalizeSlug(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || OMIT_ALIASES.has(trimmed)) return undefined;
  return trimmed;
}

/**
 * A role's own pin as a list: a single slug becomes a one-item list, a list is
 * kept only on panel roles, with omit aliases and duplicates dropped.
 */
function roleSlugs(roles: Record<string, unknown> | undefined, role: string): string[] {
  const value = roles?.[role];
  if (Array.isArray(value)) {
    if (!isPanelRole(role)) return [];
    return [...new Set(value.map(normalizeSlug).filter((slug): slug is string => slug !== undefined))];
  }
  const slug = normalizeSlug(value);
  return slug ? [slug] : [];
}

function rolesForBucket(bucket: Bucket): string[] {
  return Object.keys(ROLE_BUCKETS).filter((role) => ROLE_BUCKETS[role] === bucket);
}

/**
 * Resolve the pstack `models.json` for a host, reusing the config file's
 * precedence. `PI_CODING_AGENT_DIR` wins, else the host agent dir
 * (`~/.omp/agent` for omp, `~/.pi/agent` for pi).
 */
export function resolvePstackModelsFile(host: PstackHost, env: NodeJS.ProcessEnv = process.env): string {
  return join(resolvePstackAgentDir(host, env), "pstack", "models.json");
}

/**
 * Parse the models map best-effort. Any read error, malformed JSON, or
 * non-object document returns null so the extension injects nothing.
 */
export function loadModelsMap(file: string): ModelsMap | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;
  return parsed as ModelsMap;
}

/**
 * Unrecognized keys under `roles` or `buckets`, as `roles.<key>` / `buckets.<key>`,
 * sorted. A hand-edited typo like `roles.swarm-worker` is otherwise dropped
 * silently; the extension logs these once so the edit is not lost in silence.
 */
export function unknownModelKeys(map: ModelsMap | null): string[] {
  if (!map) return [];
  const unknown: string[] = [];
  const roles = isRecord(map.roles) ? map.roles : undefined;
  if (roles)
    for (const key of Object.keys(roles))
      if (!Object.hasOwn(ROLE_BUCKETS, key)) unknown.push(`roles.${key}`);
      else if (Array.isArray(roles[key]) && !isPanelRole(key)) unknown.push(`roles.${key} (list on a non-panel role)`);
  const buckets = isRecord(map.buckets) ? map.buckets : undefined;
  if (buckets)
    for (const key of Object.keys(buckets))
      if (!(BUCKETS as readonly string[]).includes(key)) unknown.push(`buckets.${key}`);
  return unknown.sort();
}

/**
 * Resolve a role to a model slug, or undefined (inherit parent). Order is
 * `roles[role]` -> `buckets[bucket(role)]` -> inherit-parent. The literal
 * values `inherit-parent` and `auto` resolve to undefined at every step.
 */
export function resolveRoleModel(map: ModelsMap | null, role: string): string | undefined {
  return resolveRoleModels(map, role)[0];
}

/**
 * Resolve a role to its model list, empty for inherit-parent. A panel role
 * pinned to a list returns every slug in order; every other case is the
 * single `resolveRoleModel` slug.
 */
export function resolveRoleModels(map: ModelsMap | null, role: string): string[] {
  if (!map) return [];
  const roles = isRecord(map.roles) ? map.roles : undefined;
  const direct = roleSlugs(roles, role);
  if (direct.length > 0) return direct;
  const bucket = ROLE_BUCKETS[role];
  if (!bucket) return [];
  const buckets = isRecord(map.buckets) ? map.buckets : undefined;
  const slug = buckets ? normalizeSlug(buckets[bucket]) : undefined;
  return slug ? [slug] : [];
}

/**
 * Build the grouped injection line, or undefined when the map pins nothing.
 * Lists each pinned bucket with the roles that still fall back to it, then any
 * fine-role overrides. A role with its own override is dropped from its
 * bucket's list and shown only under overrides, so no role is double-listed. A
 * pinned bucket whose every role is overridden is omitted, since its model is
 * unused.
 */
export function buildInjectionText(map: ModelsMap | null): string | undefined {
  if (!map) return undefined;
  const buckets = isRecord(map.buckets) ? map.buckets : undefined;
  const roles = isRecord(map.roles) ? map.roles : undefined;

  const isOverridden = (role: string): boolean => roleSlugs(roles, role).length > 0;

  const parts: string[] = ["pstack models."];
  for (const bucket of BUCKETS) {
    const slug = buckets ? normalizeSlug(buckets[bucket]) : undefined;
    if (!slug) continue;
    const bucketRoles = rolesForBucket(bucket).filter((role) => !isOverridden(role));
    if (bucketRoles.length === 0) continue;
    parts.push(`${bucket}: \`${slug}\` (${bucketRoles.join(", ")}).`);
  }

  const overrides: string[] = [];
  let hasPanel = false;
  for (const role of Object.keys(ROLE_BUCKETS)) {
    const slugs = roleSlugs(roles, role);
    if (slugs.length === 0) continue;
    const quoted = slugs.map((slug) => `\`${slug}\``);
    if (Array.isArray(roles?.[role])) {
      hasPanel = true;
      overrides.push(`${role}=[${quoted.join(", ")}]`);
    } else overrides.push(`${role}=${quoted[0]}`);
  }
  if (overrides.length > 0) parts.push(`overrides: ${overrides.join(", ")}.`);
  if (hasPanel)
    parts.push(
      "A bracketed list is a panel: arena-runners and interrogate-reviewers take one seat per listed model; cross-judge picks one listed model from a different vendor family than the parent.",
    );

  if (parts.length === 1) return undefined;
  parts.push(
    "When delegating for a pstack role, pass that role's model; omit `model` (inherit parent) for anything unset. A role listed under overrides wins over its bucket.",
  );
  return parts.join(" ");
}
