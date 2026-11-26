/**
 * Host half of `@local/session-trash`.
 *
 * The Client half owns every piece of trash UI; this host half owns the
 * destructive operations only the host can perform:
 *
 * 1. `/__session-trash/delete` — delete one archived session's session-log
 *    directory and its projection-cache file (the only two whitelisted
 *    locations), reporting exactly which paths were removed.
 * 2. `/__session-trash/workspace-delete` — delete a workspace directory from
 *    disk (no recycle bin), but only for the directory the live workspace
 *    registry names right now, only below a root approved for removal, and
 *    never for a protected root. The webServer returns a response only when
 *    the handler returns, so this response IS the acknowledgement that the
 *    disk is gone: the client unregisters the workspace after it.
 *
 * Both routes are registered on the Web host (`ctx.webServer`) because the
 * browser carrier exposes no plugin RPC namespace here; the route owner
 * therefore carries its own request policy (per-process token, POST only,
 * canonical ids only, archive/registry admission), as `dsh-host-webserver`
 * expects of route owners.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { lstat, readdir, realpath, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from "node:path";

/** Stable Cordis plugin name. */
export const name = "session-trash";

/** The Web host service the delete routes are registered on. */
export const inject = ["webServer"];

/** Exact HTTP path of the archived-session delete route. */
export const ROUTE_PATH = "/__session-trash/delete";

/** Exact HTTP path of the workspace directory delete route. */
export const WORKSPACE_ROUTE_PATH = "/__session-trash/workspace-delete";

/** Request header carrying the per-process route token. */
export const TOKEN_HEADER = "x-session-trash-token";

/** Browser global holding `{ token, path, workspacePath, allowedRoots }`. */
export const BROWSER_GLOBAL = "__DSH_SESSION_TRASH__";

/** Largest accepted request body; a payload carries exactly one id. */
const MAX_BODY_BYTES = 8 * 1024;

/**
 * Canonical session id: the registry and the session directories use the
 * `session-<uuid>` form, while the projection cache file is named `<uuid>.json`.
 * A bare UUID is accepted as well and normalized on the way to disk.
 */
const SESSION_ID_RE = /^(?:session-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Prefix the host gives every session id and every session directory. */
const SESSION_PREFIX = "session-";

/** Path segments of the projection cache file relative to the DSH home. */
const PROJECTION_SEGMENTS = ["storages", "session_projcache", "sessions"];

/**
 * Environment variable naming the roots whose direct children may be deleted
 * as workspace directories; when unset the drive root of the DSH home applies.
 */
const ROOTS_VARIABLE = "SESSION_TRASH_WORKSPACE_ROOTS";

/** Environment variable naming the single allowed workspace root. */
const ROOT_VARIABLE = "SESSION_TRASH_WORKSPACE_ROOT";

/**
 * Whether the path is a filesystem root, a drive root, or holds no parent
 * segment of its own. Such a path is never a deletable workspace directory.
 * @param candidate - Absolute path.
 * @returns `true` for roots that must never be removed.
 */
export function isFilesystemRoot(candidate) {
  if (typeof candidate !== "string" || candidate === "" || !isAbsolute(candidate)) return true;
  const absolute = resolve(candidate);
  return parse(absolute).root === absolute;
}

/**
 * Resolve the operator-approved roots for workspace directory deletion.
 *
 * `SESSION_TRASH_WORKSPACE_ROOTS` (a `;`-separated list) is the explicit,
 * complete list and wins outright. Otherwise `SESSION_TRASH_WORKSPACE_ROOT`
 * supplies one root, and absent both the roots are derived from where real
 * workspaces live: the drive root of the DSH home plus the drive root of every
 * directory the live workspace registry currently publishes. A configured root
 * still only admits directories below it; deriving never widens beyond the
 * drives the registry itself points at (a D:-drive workspace on a C:-only
 * default must work, and a root that is never named never admits anything).
 * @param env - Environment to read.
 * @param home - Absolute DSH home.
 * @param candidates - Extra directories (registered workspace paths) whose roots
 *   join the derived set. Ignored when a root is configured explicitly.
 * @returns Absolute roots, deduplicated, in configuration order.
 */
export function workspaceRootsOf(env, home, candidates) {
  const source = env === undefined || env === null ? {} : env;
  const configured = [];
  const listed = source[ROOTS_VARIABLE];
  if (typeof listed === "string" && listed !== "") {
    for (const part of listed.split(";")) {
      const candidate = part.trim();
      if (candidate !== "" && isAbsolute(candidate)) configured.push(resolve(candidate));
    }
  } else {
    const single = source[ROOT_VARIABLE];
    if (typeof single === "string" && single !== "" && isAbsolute(single)) configured.push(resolve(single));
  }
  if (configured.length === 0) {
    const base = typeof home === "string" && isAbsolute(home) ? resolve(home) : resolve(join(homedir(), ".dsh"));
    configured.push(parse(base).root);
    for (const candidate of Array.isArray(candidates) ? candidates : []) {
      if (typeof candidate !== "string" || candidate === "" || !isAbsolute(candidate)) continue;
      configured.push(parse(resolve(candidate)).root);
    }
  }
  const seen = new Set();
  const roots = [];
  for (const candidate of configured) {
    const key = candidate.replace(/[\\/]+$/, "").replace(/\\/g, "/").toLowerCase();
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    roots.push(candidate);
  }
  return roots;
}

/**
 * Every directory path the live registry currently publishes, deduplicated.
 * @param registry - Workspace registry service.
 * @returns Absolute-looking paths; empty when the registry is unreadable.
 */
export function registryPathsOf(registry) {
  const paths = [];
  if (registry === undefined || registry === null) return paths;
  let rows;
  try {
    rows = typeof registry.list === "function" ? registry.list() : null;
  } catch (error) {
    rows = null;
  }
  for (const row of Array.isArray(rows) ? rows : []) {
    if (row === undefined || row === null) continue;
    const path = typeof row.path === "string" ? row.path : "";
    if (path !== "" && isAbsolute(path)) paths.push(path);
  }
  return paths;
}

/**
 * Whether a value is a canonical session id (`session-<uuid>` or a bare UUID).
 * @param value - Candidate session id.
 * @returns `true` for the forms the host actually publishes.
 */
export function isSessionId(value) {
  return typeof value === "string" && SESSION_ID_RE.test(value);
}

/**
 * The bare UUID text of a session id: the projection cache file drops the
 * `session-` prefix the registry uses.
 * @param sessionId - Valid session id.
 * @returns The 36-character UUID text.
 */
export function sessionKeyOf(sessionId) {
  return sessionId.startsWith(SESSION_PREFIX) ? sessionId.slice(SESSION_PREFIX.length) : sessionId;
}

/**
 * The directory name of a session on disk, which always carries the prefix.
 * @param sessionId - Valid session id.
 * @returns The `session-<uuid>` directory name.
 */
export function sessionDirectoryNameOf(sessionId) {
  return SESSION_PREFIX + sessionKeyOf(sessionId);
}

/**
 * Resolve the DSH home directory the destructive whitelist is relative to.
 * @param env - Environment to read; `DSH_HOME` wins when it is absolute.
 * @returns The absolute DSH home directory.
 */
export function dshHomeOf(env = process.env) {
  const configured = env === undefined || env === null ? undefined : env.DSH_HOME;
  if (typeof configured === "string" && configured !== "" && isAbsolute(configured)) return resolve(configured);
  return join(homedir(), ".dsh");
}

/**
 * Whether an absolute path lives inside a root (the root itself counts).
 * @param root - Absolute allowed root.
 * @param candidate - Absolute candidate path.
 * @returns `true` when the candidate is the root or one of its descendants.
 */
export function withinRoot(root, candidate) {
  if (typeof root !== "string" || typeof candidate !== "string") return false;
  // `resolve("D:\\")` already ends with a separator, so the naive
  // `root + sep` test never matched a drive root and every registered
  // workspace on that drive was judged outside-root.
  const base = resolve(root);
  const target = resolve(candidate);
  if (target === base) return true;
  const prefix = base.endsWith(sep) ? base : base + sep;
  return target.startsWith(prefix);
}

/**
 * Case- and separator-insensitive comparison of two Windows-shaped paths.
 * @param left - First path.
 * @param right - Second path.
 * @returns `true` when both are non-empty and name the same path.
 */
export function samePath(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  if (left === "" || right === "") return false;
  const normalize = function (value) {
    const trimmed = value.replace(/[\\/]+$/, "");
    if (trimmed === "") return value.replace(/\\/g, "/").toLowerCase();
    return trimmed.replace(/\\/g, "/").toLowerCase();
  };
  return normalize(left) === normalize(right);
}

/**
 * Resolve a protected path the way the filesystem sees it, tolerating a path
 * that does not exist (a stale profile variable) by falling back to itself.
 * @param candidate - Absolute path.
 * @returns The real absolute path.
 */
async function realpathOf(candidate) {
  try {
    return await realpath(candidate);
  } catch (error) {
    return candidate;
  }
}

/**
 * The projection-cache file for one session.
 * @param home - Absolute DSH home.
 * @param sessionId - Valid session id.
 * @returns The absolute cache file path.
 */
export function projectionFileOf(home, sessionId) {
  // The cache file is named after the bare UUID, never the `session-` form.
  return join(home, ...PROJECTION_SEGMENTS, sessionKeyOf(sessionId) + ".json");
}

/**
 * Enumerate the existing whitelisted targets for one session. Only a directory
 * under `<home>/sessions/<project>/` that carries the session id as its own
 * name, plus the projection cache file, ever qualify.
 *
 * Every whitelisted path that exists but is *not* the expected kind is returned
 * through `problems` instead of being skipped. Skipping was a false-success
 * hole: when the cache slot was a directory (or a name differed by a trailing
 * dot/space), the path was neither deleted nor reported, the answer still said
 * `removed: true, complete: true`, and the client hid a session that was still
 * on disk.
 *
 * Names are matched by reading the project directories, not by composing the
 * path from the id: a directory written with trailing dots or spaces keeps that
 * spelling on disk, and a composed path would miss the real one.
 * @param home - Absolute DSH home.
 * @param sessionId - Valid session id.
 * @returns `{ targets, problems }` — existing paths to delete and paths that
 *   exist but cannot be deleted as this plugin defines them.
 */
export async function existingTargets(home, sessionId) {
  const targets = [];
  const problems = [];
  const sessionsRoot = join(home, "sessions");
  const directoryName = sessionDirectoryNameOf(sessionId);
  /** A name that only differs by trailing dots/spaces may be the same entry. */
  const sameName = function (name) {
    return name.replace(/[.\s]+$/, "") === directoryName;
  };
  // Two-phase collection. Candidates are gathered from *every* project
  // directory first and arbitrated once, because a per-directory decision did
  // not survive the fact that the delete step is global: two projects that each
  // held one trailing-dot/space spelling were each judged "exactly one, safe"
  // and one click deleted both of them.
  const exact = [];
  const loose = [];
  /** Set when the exact spelling could not be ruled out, so no look-alike may stand in. */
  let fallbackBlocked = false;
  let groups;
  try {
    groups = await readdir(sessionsRoot, { withFileTypes: true });
  } catch (error) {
    if (!(error !== null && error !== undefined && error.code === "ENOENT")) {
      problems.push({ kind: "session-directory", path: sessionsRoot, error: messageOf(error) });
    }
    groups = [];
  }
  for (const group of groups) {
    if (!group.isDirectory()) {
      // A project entry that is a link could hide a whole directory tree of
      // sessions outside the walk; report it instead of assuming "no session
      // here". A plain file also cannot hold a session directory — unless it
      // carries this session's exact name, which means the session path itself
      // was replaced by something else. Guessing from a look-alike then would
      // delete the wrong directory, so it is reported instead.
      const entryPath = join(sessionsRoot, group.name);
      if (group.isSymbolicLink()) {
        // A link may reach the exact session directory this walk cannot see, so
        // it blocks the look-alike fallback in addition to being reported.
        fallbackBlocked = true;
        problems.push({ kind: "session-directory", path: entryPath, error: "redirecting-link" });
      } else if (group.name === directoryName || sameName(group.name)) {
        fallbackBlocked = true;
        problems.push({ kind: "session-directory", path: entryPath, error: "unexpected-kind" });
      }
      continue;
    }
    const groupDirectory = join(sessionsRoot, group.name);
    let children;
    try {
      children = await readdir(groupDirectory, { withFileTypes: true });
    } catch (error) {
      if (error !== null && error !== undefined && error.code === "ENOENT") continue;
      // A project directory we cannot read might hold this session. Skipping it
      // silently let the scan answer `complete: true` while a copy survived, and
      // it also hid the exact-name entry that should have outranked a loose one.
      fallbackBlocked = true;
      problems.push({ kind: "session-directory", path: groupDirectory, error: "unreadable-project: " + messageOf(error) });
      continue;
    }
    for (const child of children) {
      if (child.name === directoryName) {
        exact.push({ groupDirectory, name: child.name });
      } else if (sameName(child.name)) {
        loose.push({ groupDirectory, name: child.name });
      }
    }
  }
  // The exact spelling wins globally. Only when no entry anywhere uses it may a
  // single trailing-dot/space spelling stand in — and "single" is counted across
  // all projects, not within each one.
  let candidates;
  if (exact.length > 0) {
    candidates = exact;
  } else if (loose.length > 1) {
    for (const entry of loose) {
      problems.push({ kind: "session-directory", path: join(entry.groupDirectory, entry.name), error: "ambiguous-name" });
    }
    candidates = [];
  } else if (fallbackBlocked) {
    // A project we could not list might hold the exact spelling that would have
    // outranked this look-alike. Adopting it anyway deleted the wrong directory
    // (measured with a denied ACL); refuse and let the problem speak instead.
    candidates = [];
  } else {
    candidates = loose;
  }
  for (const candidate of candidates) {
    const directory = join(candidate.groupDirectory, candidate.name);
    if (!withinRoot(sessionsRoot, directory)) {
      problems.push({ kind: "session-directory", path: directory, error: "outside-root" });
      continue;
    }
    let link;
    try {
      link = await lstat(directory);
    } catch (error) {
      if (error !== null && error !== undefined && error.code === "ENOENT") continue;
      problems.push({ kind: "session-directory", path: directory, error: messageOf(error) });
      continue;
    }
    if (link.isSymbolicLink()) {
      // Deleting through a link can reach a target outside the whitelist.
      problems.push({ kind: "session-directory", path: directory, error: "redirecting-link" });
      continue;
    }
    if (!link.isDirectory()) {
      problems.push({ kind: "session-directory", path: directory, error: "unexpected-kind" });
      continue;
    }
    targets.push({ kind: "session-directory", path: directory });
  }
  const projectionRoot = join(home, ...PROJECTION_SEGMENTS);
  const projection = projectionFileOf(home, sessionId);
  let projectionInfo = null;
  try {
    projectionInfo = await lstat(projection);
  } catch (error) {
    if (!(error !== null && error !== undefined && error.code === "ENOENT")) {
      problems.push({ kind: "projection-cache", path: projection, error: messageOf(error) });
    }
  }
  if (projectionInfo !== null) {
    if (!withinRoot(projectionRoot, projection)) {
      problems.push({ kind: "projection-cache", path: projection, error: "outside-root" });
    } else if (!projectionInfo.isFile()) {
      problems.push({ kind: "projection-cache", path: projection, error: "unexpected-kind" });
    } else {
      targets.push({ kind: "projection-cache", path: projection });
    }
  }
  return { targets, problems };
}

/**
 * Delete one archived session's whitelisted data, reporting exactly what
 * happened.
 *
 * Every target is resolved and validated before the first `rm`, so an invalid
 * or unknown session never removes anything. A failure on one target no longer
 * hides the targets that were already removed: the result always carries the
 * removed paths, the failed paths with their reasons, and whether the deletion
 * is complete.
 *
 * `removed` means "this call actually deleted files". A session whose targets
 * are all already gone has nothing left to delete: that is reported through
 * `missing: true` (and `complete: true`), never as `removed: true`. The client
 * needs the distinction — reporting "deleted" for a no-op made a session
 * disappear from the UI while the disk had not changed, which is exactly the
 * false success this route must not produce.
 * @param request - Absolute home, validated session id, and archive admission.
 * @returns `{ removed, missing, complete, paths, failures, error }`.
 */
export async function deleteSessionData(request) {
  const home = request === undefined || request === null ? "" : request.home;
  const sessionId = request === undefined || request === null ? "" : request.sessionId;
  if (typeof home !== "string" || home === "" || !isAbsolute(home)) {
    return { removed: false, missing: false, complete: false, paths: [], failures: [], error: "invalid-home" };
  }
  if (!isSessionId(sessionId)) {
    return { removed: false, missing: false, complete: false, paths: [], failures: [], error: "invalid-session-id" };
  }
  if (request.archived === false) {
    return { removed: false, missing: false, complete: false, paths: [], failures: [], error: "not-archived" };
  }
  let scan;
  try {
    scan = await existingTargets(home, sessionId);
  } catch (error) {
    return { removed: false, missing: false, complete: false, paths: [], failures: [], error: messageOf(error) };
  }
  const targets = scan.targets;
  const paths = [];
  const failures = scan.problems.slice();
  for (const target of targets) {
    try {
      await rm(target.path, { recursive: target.kind === "session-directory", force: true });
      paths.push(target.path);
    } catch (error) {
      failures.push({ kind: target.kind, path: target.path, error: messageOf(error) });
    }
  }
  const complete = failures.length === 0;
  return {
    removed: paths.length > 0,
    missing: targets.length === 0 && failures.length === 0,
    complete: complete,
    paths: paths,
    failures: failures,
    error: complete ? "" : messageOf(failures[0].error)
  };
}

/**
 * Resolve the workspace record the live registry publishes for one id.
 * @param registry - Workspace registry service.
 * @param workspaceId - Workspace id from the request.
 * @returns `{ id, path }` for an existing record, or `null`.
 */
export function registryEntryOf(registry, workspaceId) {
  if (registry === undefined || registry === null) return null;
  if (typeof workspaceId !== "string" || workspaceId === "") return null;
  if (typeof registry.get === "function") {
    let entity;
    try {
      entity = registry.get(workspaceId);
    } catch (error) {
      entity = undefined;
    }
    if (entity !== undefined && entity !== null) {
      const path = typeof entity.path === "string" ? entity.path : "";
      return path === "" ? null : { id: workspaceId, path: path };
    }
  }
  if (typeof registry.list === "function") {
    let list;
    try {
      list = registry.list();
    } catch (error) {
      list = null;
    }
    for (const candidate of list || []) {
      if (candidate === undefined || candidate === null) continue;
      if (candidate.id !== workspaceId && candidate.workspaceId !== workspaceId) continue;
      const path = typeof candidate.path === "string" ? candidate.path : "";
      return path === "" ? null : { id: workspaceId, path: path };
    }
  }
  return null;
}

/**
 * Check whether a directory may be deleted from disk.
 *
 * The checks are layered because this call destroys data: the directory must be
 * the very directory the live registry names, it must live inside an approved
 * root (any depth below it, so workspaces under `C:\Users\x\projects` are still
 * deletable), it must be a real directory rather than a link to one, and it
 * must neither be nor contain a protected path.
 *
 * Every candidate is compared on its resolved real path, so `..`, junctions and
 * symbolic links cannot route the removal outside the approved roots or into a
 * protected directory.
 * @param request - Directory, approved roots, registry path, DSH home, extra protected paths.
 * @returns `{ ok: true, path, realPath }` or `{ ok: false, error, detail }`.
 */
export async function workspaceDeleteCheck(request) {
  const source = request === undefined || request === null ? {} : request;
  const directory = typeof source.directory === "string" ? source.directory : "";
  const roots = Array.isArray(source.roots) ? source.roots : [];
  const registryPath = typeof source.registryPath === "string" ? source.registryPath : "";
  const dshHome = typeof source.dshHome === "string" ? source.dshHome : "";
  if (directory === "" || !isAbsolute(directory)) return { ok: false, error: "invalid-directory", detail: "" };
  const absolute = resolve(directory);
  if (!samePath(absolute, registryPath)) {
    return { ok: false, error: "workspace-mismatch", detail: "the workspace registry names a different directory" };
  }
  const protectedPaths = [];
  for (const candidate of [dshHome, homedir()]) {
    if (typeof candidate === "string" && candidate !== "" && isAbsolute(candidate)) protectedPaths.push(resolve(candidate));
  }
  if (Array.isArray(source.protectedPaths)) {
    for (const candidate of source.protectedPaths) {
      if (typeof candidate === "string" && candidate !== "" && isAbsolute(candidate)) protectedPaths.push(resolve(candidate));
    }
  }
  const rootPaths = [];
  for (const root of roots) {
    if (typeof root === "string" && root !== "" && isAbsolute(root)) rootPaths.push(resolve(root));
  }
  if (rootPaths.length === 0) return { ok: false, error: "outside-root", detail: "no approved workspace root is configured" };
  const approved = function (candidate) {
    for (const root of rootPaths) {
      if (withinRoot(root, candidate)) return true;
    }
    return false;
  };
  let realDirectory;
  try {
    realDirectory = await realpath(absolute);
  } catch (error) {
    if (error && error.code === "ENOENT") return { ok: false, error: "missing-directory", detail: "" };
    return { ok: false, error: "stat-failed", detail: messageOf(error) };
  }
  // A real path inside a root counts only when the registered path itself is
  // inside that same root: a link that merely points into a root is not a
  // workspace the operator approved for removal.
  if (!approved(absolute) || !approved(realDirectory)) {
    return { ok: false, error: "outside-root", detail: "the directory is not inside an approved workspace root" };
  }
  let linkInfo;
  try {
    linkInfo = await lstat(absolute);
  } catch (error) {
    if (error && error.code === "ENOENT") return { ok: false, error: "missing-directory", detail: "" };
    return { ok: false, error: "stat-failed", detail: messageOf(error) };
  }
  if (linkInfo && typeof linkInfo.isSymbolicLink === "function" && linkInfo.isSymbolicLink()) {
    return { ok: false, error: "not-a-directory", detail: "the registered path is a link to another directory" };
  }
  // lstat is not a reliable platform oracle: this Node reports Windows
  // junctions as plain directories, so a link whose removal would silently
  // mutate the target has to be recognised a second way.
  if (await isRedirectingLink(absolute)) {
    return { ok: false, error: "not-a-directory", detail: "the registered path is a link to another directory" };
  }
  if (isFilesystemRoot(absolute) || isFilesystemRoot(realDirectory)) {
    return { ok: false, error: "protected-root", detail: "the directory is a filesystem root" };
  }
  for (const protectedPath of protectedPaths) {
    const realProtected = await realpathOf(protectedPath);
    if (samePath(absolute, protectedPath) || samePath(realDirectory, realProtected)) {
      return { ok: false, error: "protected-root", detail: "the directory is itself a protected directory" };
    }
    // Only the containment that is true of both forms is decisive: a protected
    // path nested inside the candidate means the candidate itself is protected.
    for (const protectedCandidate of [protectedPath, realProtected]) {
      if (withinRoot(realDirectory, protectedCandidate)) {
        return { ok: false, error: "protected-root", detail: "a protected directory lives inside this workspace" };
      }
    }
  }
  // The OS temp directory is protected explicitly: the drive roots contributed
  // by registered workspaces would otherwise expose throwaway trees below it.
  // The candidate is compared in its real form too, because this process may
  // itself run with `TMP`/`TEMP` pointing into the tree being deleted.
  const scratch = resolve(tmpdir());
  const realScratch = await realpathOf(scratch);
  if (samePath(absolute, scratch) || withinRoot(realDirectory, scratch) || withinRoot(realDirectory, realScratch)) {
    return { ok: false, error: "protected-root", detail: "the directory holds the operating-system temp directory" };
  }
  let info;
  try {
    info = await stat(absolute);
  } catch (error) {
    if (error && error.code === "ENOENT") return { ok: false, error: "missing-directory", detail: "" };
    return { ok: false, error: "stat-failed", detail: messageOf(error) };
  }
  if (!info.isDirectory()) return { ok: false, error: "not-a-directory", detail: "the path is not a directory" };
  return { ok: true, path: absolute, realPath: realDirectory };
}

/**
 * Whether a path is a directory link whose removal would act on the target
 * instead of the entry.
 *
 * `lstat(...).isSymbolicLink()` answers true for POSIX symlinks and for
 * Windows junctions on most Node builds, but this platform reports junctions as
 * ordinary directories. Reading the directory itself fails with `EINVAL` on a
 * link and succeeds on a real directory, which is measured rather than assumed.
 * A permission error is not evidence of a link, so it counts as "not a link";
 * the real-path containment check still covers that case.
 * @param path - Absolute path to the candidate.
 * @returns `true` when the path redirects somewhere else.
 */
export async function isRedirectingLink(path) {
  if (typeof path !== "string" || path === "") return true;
  let info;
  try {
    info = await lstat(path);
  } catch (error) {
    // A vanished or unreadable path is refused by the caller's other guards.
    return false;
  }
  if (info && typeof info.isSymbolicLink === "function" && info.isSymbolicLink()) return true;
  // Junction identity, which the junction-to-plain-directory report hides: a
  // junction and its target share the file index, so `lstat` reports the very
  // same `dev`/`ino` pair for both while a real directory has its own.
  let real;
  try {
    real = await realpath(path);
  } catch (error) {
    return false;
  }
  if (samePath(real, path)) return false;
  let twin;
  try {
    twin = await lstat(real);
  } catch (error) {
    return false;
  }
  return Boolean(twin) && twin.dev === info.dev && twin.ino === info.ino;
}

/**
 * Delete one workspace directory after {@link workspaceDeleteCheck} admits it.
 * Files are removed directly, never through the operating-system recycle bin;
 * the directory is re-checked afterwards so a partial removal is reported.
 * @param request - Same request shape as {@link workspaceDeleteCheck}.
 * @returns `{ removed, paths, failures, error, detail }`.
 */
export async function deleteWorkspaceDirectory(request) {
  const check = await workspaceDeleteCheck(request);
  if (check.ok !== true) {
    return { removed: false, paths: [], failures: [], error: check.error, detail: check.detail };
  }
  if (await isRedirectingLink(check.path)) {
    return {
      removed: false,
      paths: [],
      failures: [{ path: check.path, error: "the path is a link to another directory" }],
      error: "not-a-directory",
      detail: "the registered path is a link to another directory"
    };
  }
  try {
    await rm(check.path, { recursive: true, force: true });
  } catch (error) {
    return { removed: false, paths: [], failures: [{ path: check.path, error: messageOf(error) }], error: "delete-failed", detail: messageOf(error) };
  }
  let remaining = false;
  try {
    const after = await lstat(check.path);
    remaining = after !== undefined && after !== null;
  } catch (error) {
    // A vanished path, or a link left behind by a removal inside the target, is
    // not a workspace directory that survived the removal.
    remaining = !(error && error.code === "ENOENT");
  }
  if (remaining) {
    return {
      removed: false,
      paths: [],
      failures: [{ path: check.path, error: "the directory still exists" }],
      error: "delete-incomplete",
      detail: "the directory still exists after removal"
    };
  }
  return { removed: true, paths: [check.path], failures: [], error: "", detail: "" };
}

/** Read a session id out of a request body, or `null` when malformed. */
function sessionIdOfBody(body) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const sessionId = body.sessionId;
  return isSessionId(sessionId) ? sessionId : null;
}

/** Read a workspace id out of a request body, or `null` when malformed. */
function workspaceIdOfBody(body) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const workspaceId = body.workspaceId;
  if (typeof workspaceId !== "string" || workspaceId === "" || workspaceId.length > 128) return null;
  return workspaceId;
}

/** Constant-time token comparison over UTF-8 bytes of equal length. */
function tokenMatches(actual, expected) {
  if (typeof actual !== "string" || typeof expected !== "string" || actual.length !== expected.length) return false;
  const left = Buffer.from(actual, "utf8");
  const right = Buffer.from(expected, "utf8");
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Render an error's message. */
function messageOf(error) {
  if (error instanceof Error) return error.message;
  return String(error);
}

/**
 * Find the workspace registry service. The host exposes it by name; when the
 * context does not offer `get`, the service property is the fallback.
 *
 * The lookup stays inject-free: a Cordis context throws when a service property
 * is read without `inject`, and reading it directly used to abort `apply` and
 * leave both routes unregistered. Callers that need admission run this per
 * request (`approvedRoots()`, the two handlers), so an unavailable registry is
 * a temporary state the next request re-checks — it is logged, and callers turn
 * it into 503 / 409 rather than deleting anything.
 * @param ctx - Host plugin context.
 * @returns The registry service, or `undefined` when unavailable.
 */
function serviceRegistryOf(ctx) {
  if (ctx === undefined || ctx === null) {
    logLine(ctx, "warn", "session-trash: host context missing, workspace registry unavailable");
    return undefined;
  }
  if (typeof ctx.get === "function") {
    try {
      const value = ctx.get("workspaceRegistry");
      if (value !== undefined && value !== null) return value;
    } catch (error) {
      // The inject-free lookup is the only safe path on a Cordis context.
    }
    logLine(ctx, "warn", "session-trash: workspace registry not resolvable without inject; refusal until it is");
    return undefined;
  }
  try {
    const value = ctx.workspaceRegistry;
    return value === null ? undefined : value;
  } catch (error) {
    logLine(ctx, "warn", "session-trash: reading ctx.workspaceRegistry failed: " + messageOf(error));
    return undefined;
  }
}

/**
 * Log one line when the host context carries a logger. Logging must never
 * break a delete response.
 * @param ctx - Host plugin context.
 * @param level - Logger method name.
 * @param message - Completed message text.
 */
function logLine(ctx, level, message) {
  const logger = ctx === undefined || ctx === null ? null : ctx.logger;
  if (!logger || typeof logger[level] !== "function") return;
  try {
    logger[level](message);
  } catch (error) {
    // Swallow logger failures.
  }
}

/** Read a small JSON request body, rejecting oversized ones. */
function readJsonBody(req) {
  return new Promise(function (resolveBody, rejectBody) {
    let size = 0;
    const chunks = [];
    req.on("data", function (chunk) {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        rejectBody(new Error("body-too-large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", function () {
      if (size === 0) {
        rejectBody(new Error("empty-body"));
        return;
      }
      try {
        resolveBody(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        rejectBody(new Error("invalid-json"));
      }
    });
    req.on("error", function (error) {
      rejectBody(error);
    });
  });
}

/** Write one JSON response. */
function writeJson(res, status, value) {
  const text = JSON.stringify(value);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": String(Buffer.byteLength(text, "utf8")),
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(text);
}

/**
 * HTTP status for one `deleteSessionData` result.
 *
 * Only a complete removal and "nothing left on disk" are success. A partial
 * removal (some targets gone, some failed) is a failure: answering 200 there
 * made the client claim "deleted N conversations" while a cache file was still
 * on disk.
 * @param result - Value returned by `deleteSessionData`.
 * @returns `200` for removed-and-complete or missing, `500` otherwise.
 */
export function sessionStatusOf(result) {
  if (result === undefined || result === null) return 500;
  if (result.removed && result.complete) return 200;
  if (result.missing) return 200;
  return 500;
}

/**
 * Mount the destructive routes and inject their browser-visible token.
 * @param ctx - Host plugin context.
 */
export function apply(ctx) {
  const token = randomBytes(24).toString("hex");
  const home = dshHomeOf();
  // Roots are resolved again per request (see `approvedRoots`) because the live
  // registry can name a workspace on a drive the boot-time default never saw;
  // the injection below is a best-effort hint for the panel, not the authority.
  // It is filled in when the browser table is built, after boot has resolved
  // every service: reading the registry inside `apply` is not possible without
  // `inject`, and a property read there aborted the whole plugin (no routes).
  let roots = workspaceRootsOf(process.env, home, []);
  const approvedRoots = function () {
    const candidates = registryPathsOf(serviceRegistryOf(ctx));
    const resolved = workspaceRootsOf(process.env, home, candidates);
    for (const candidate of candidates) {
      const root = parse(resolve(candidate)).root;
      const known = resolved.some(function (value) {
        return samePath(value, root);
      });
      if (!known) resolved.push(root);
    }
    return resolved;
  };
  const profileDir =
    typeof process.env.DSH_PROFILE_DIR === "string" && isAbsolute(process.env.DSH_PROFILE_DIR) ? resolve(process.env.DSH_PROFILE_DIR) : "";
  const protectedWorkspacePaths = [profileDir].filter(function (candidate) {
    return candidate !== "";
  });

  ctx.inject(["webServer"], function (web) {
    const sessionHandler = async function (req, res) {
      if (req.method !== "POST") {
        res.writeHead(405, { allow: "POST", "content-type": "text/plain; charset=utf-8" });
        res.end("method not allowed");
        return;
      }
      if (!tokenMatches(req.headers[TOKEN_HEADER], token)) {
        writeJson(res, 401, { removed: false, error: "unauthorized" });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch (error) {
        writeJson(res, 400, { removed: false, error: messageOf(error) });
        return;
      }
      const sessionId = sessionIdOfBody(body);
      if (sessionId === null) {
        writeJson(res, 400, { removed: false, error: "invalid-session-id" });
        return;
      }
      const registry = serviceRegistryOf(ctx);
      const archived = registry === undefined || registry === null ? undefined : registry.archivedSessionIds;
      if (!Array.isArray(archived)) {
        // Without the archive admission set the route must not delete anything.
        writeJson(res, 503, { removed: false, error: "host-unavailable" });
        return;
      }
      if (!archived.includes(sessionId)) {
        writeJson(res, 409, { removed: false, error: "not-archived" });
        return;
      }
      const result = await deleteSessionData({ home: home, sessionId: sessionId, archived: true });
      if (result.failures.length > 0) {
        logLine(ctx, "warn", "session-trash: partial delete for " + sessionId + ": " + JSON.stringify(result.failures));
      }
      const status = sessionStatusOf(result);
      if (status === 200) {
        if (result.removed) {
          logLine(ctx, "info", "session-trash: removed archived session " + sessionId + " (" + result.paths.join("; ") + ")");
        } else {
          // Nothing on disk to delete: 200 with `removed: false`, so the caller
          // can tell "already gone" from "deleted now" instead of hiding a
          // session whose files were never there.
          logLine(ctx, "info", "session-trash: session " + sessionId + " has no files left on disk");
        }
        writeJson(res, 200, result);
        return;
      }
      // A partial removal (some targets gone, some failed) is a failure: calling
      // it success made the client claim "deleted N conversations" while the
      // cache file was still on disk.
      logLine(ctx, "warn", "session-trash: delete failed for " + sessionId + ": " + result.error);
      writeJson(res, status, result);
    };

    const workspaceHandler = async function (req, res) {
      if (req.method !== "POST") {
        res.writeHead(405, { allow: "POST", "content-type": "text/plain; charset=utf-8" });
        res.end("method not allowed");
        return;
      }
      if (!tokenMatches(req.headers[TOKEN_HEADER], token)) {
        writeJson(res, 401, { removed: false, error: "unauthorized" });
        return;
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch (error) {
        writeJson(res, 400, { removed: false, error: messageOf(error) });
        return;
      }
      const workspaceId = workspaceIdOfBody(body);
      if (workspaceId === null) {
        writeJson(res, 400, { removed: false, error: "invalid-workspace-id" });
        return;
      }
      const registry = serviceRegistryOf(ctx);
      const entry = registryEntryOf(registry, workspaceId);
      if (entry === null) {
        // The live registry is the only source of a directory path: a workspace
        // the host no longer knows can never be deleted from this route.
        writeJson(res, 409, { removed: false, error: "workspace-unknown" });
        return;
      }
      const result = await deleteWorkspaceDirectory({
        directory: entry.path,
        registryPath: entry.path,
        roots: approvedRoots(),
        dshHome: home,
        protectedPaths: protectedWorkspacePaths
      });
      if (result.removed) {
        logLine(ctx, "warn", "session-trash: deleted workspace directory " + entry.path + " (workspace " + workspaceId + ")");
        writeJson(res, 200, result);
        return;
      }
      if (result.error === "missing-directory") {
        // Nothing left on disk; the caller reports the workspace as gone.
        writeJson(res, 200, result);
        return;
      }
      if (result.error === "outside-root") {
        // Name the roots that were consulted: the usual cause is a workspace on
        // a drive the operator never approved, and the message must say so.
        result.roots = approvedRoots();
      }
      logLine(ctx, "warn", "session-trash: workspace delete refused for " + workspaceId + ": " + result.error + " " + result.detail);
      writeJson(res, 500, result);
    };

    web.effect(function () {
      return web.webServer.register({ kind: "exact", path: ROUTE_PATH, handler: sessionHandler });
    }, "session-trash: delete route");
    web.effect(function () {
      return web.webServer.register({ kind: "exact", path: WORKSPACE_ROUTE_PATH, handler: workspaceHandler });
    }, "session-trash: workspace delete route");
    web.effect(function () {
      return web.on("webserver/index-inject", function (table) {
        // Boot has settled by now, so the inject-free lookup sees the live
        // registry and the hint names every drive a workspace lives on.
        roots = workspaceRootsOf(process.env, home, registryPathsOf(serviceRegistryOf(ctx)));
        table.push({
          kind: "global",
          name: BROWSER_GLOBAL,
          value: { token: token, path: ROUTE_PATH, workspacePath: WORKSPACE_ROUTE_PATH, allowedRoots: roots }
        });
      });
    }, "session-trash: browser token");
  });
}
