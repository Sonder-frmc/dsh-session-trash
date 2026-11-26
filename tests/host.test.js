/**
 * Host-half tests for `@local/session-trash`.
 *
 * Run: node D:\Plugin\tests\host.test.js
 *
 * Every filesystem case runs inside a throwaway DSH home and a throwaway
 * workspace root below the OS temp directory; nothing outside them is touched.
 */
import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, parse } from "node:path";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const pluginDir = join(dirname(fileURLToPath(import.meta.url)), "..", "plugins", "session-trash");
const host = await import(new URL("../plugins/session-trash/lib/index.js", import.meta.url).href);

const SESSION_A = "session-11111111-2222-3333-4444-555555555555";
const SESSION_B = "session-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const WORKSPACE_ID = "ws-1";

/** Create a throwaway directory tree and return its path. */
async function tempRoot(prefix) {
  return mkdtemp(join(tmpdir(), prefix));
}

/** Remove a throwaway tree, breaking links first so a junction is never followed. */
async function removeTree(directory) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      await rm(directory, { recursive: true, force: true });
      return;
    } catch (error) {
      // A junction inside the tree can keep the parent non-empty; unlinking the
      // links by hand and retrying is enough for a throwaway directory. The
      // retry is deliberate: this platform can report ENOTEMPTY for a tree that
      // a later attempt removes, and a cleanup error must not fail a test.
      let entries = [];
      try {
        entries = await readdir(directory, { withFileTypes: true });
      } catch (inner) {
        return;
      }
      for (const entry of entries) {
        const child = join(directory, entry.name);
        if (entry.isSymbolicLink()) await rm(child, { force: true }).catch(function () {});
        else await removeTree(child);
      }
      await new Promise(function (resolveDelay) {
        setTimeout(resolveDelay, 40);
      });
    }
  }
  await rm(directory, { recursive: true, force: true }).catch(function () {});
}

/** Create `<root>/sessions/<group>/<sessionId>/` with one file. */
async function plantSession(home, group, sessionId) {
  const directory = join(home, "sessions", group, sessionId);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "session.jsonl"), "{}\n", "utf8");
  return directory;
}

/** Create the projection cache file for one session (named after the bare UUID). */
async function plantCache(home, sessionId, body = "{}") {
  const directory = join(home, "storages", "session_projcache", "sessions");
  await mkdir(directory, { recursive: true });
  const file = join(directory, sessionId.replace(/^session-/, "") + ".json");
  await writeFile(file, body, "utf8");
  return file;
}

/** Whether a path exists. */
async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch (error) {
    return false;
  }
}

/** Build a request/response pair and run a route handler over it. */
async function invoke(handler, request) {
  const req = new PassThrough();
  const res = new PassThrough();
  const chunks = [];
  res.on("data", function (chunk) {
    chunks.push(chunk);
  });
  const done = new Promise(function (resolve) {
    res.on("finish", resolve);
  });
  res.writeHead = function (status, headers) {
    res.statusCode = status;
    res.headers = headers || {};
    return res;
  };
  req.method = request.method || "POST";
  req.headers = request.headers || {};
  req.url = request.url || "/";
  const pending = handler(req, res);
  // A rejected body (oversized payload) destroys the request; the response then
  // never finishes on its own, so settle it explicitly.
  res.end = function (chunk) {
    if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk));
    res.emit("finish");
  };
  if (request.body !== undefined) req.end(typeof request.body === "string" ? request.body : JSON.stringify(request.body));
  else req.end();
  await Promise.all([done, pending]);
  const text = Buffer.concat(chunks).toString("utf8");
  let body = null;
  try {
    body = text === "" ? null : JSON.parse(text);
  } catch (error) {
    body = text;
  }
  return { status: res.statusCode, headers: res.headers, body: body };
}

/**
 * A host context standing in for Cordis: it records the effects and exposes the
 * injected services, so the routes can be exercised without a live host.
 */
function makeContext(options) {
  const captured = { routes: [], globals: [], disposers: [] };
  const web = {
    webServer: {
      register: function (entry) {
        captured.routes.push(entry);
        return function () {};
      }
    },
    on: function (event, handler) {
      if (event === "webserver/index-inject") {
        const table = [];
        handler(table);
        captured.globals.push.apply(captured.globals, table);
      }
      return function () {};
    },
    effect: function (factory, label) {
      const dispose = factory();
      captured.disposers.push({ label: label, dispose: dispose });
      return dispose;
    },
    inject: function (deps, callback) {
      captured.deps = deps;
      callback(web);
    }
  };
  const ctx = {
    captured: captured,
    logger: {
      info: function () {},
      warn: function () {},
      debug: function () {},

      error: function () {}
    },
    get: function (serviceName) {
      if (serviceName === "workspaceRegistry" && options.registry) return options.registry;
      return undefined;
    },
    inject: function (deps, callback) {
      if (deps.indexOf("webServer") >= 0) callback(web);
    }
  };
  return ctx;
}

/** A registry double for the two routes. */
function makeRegistry(entries, archived) {
  const byId = new Map(entries.map(function (entry) {
    return [entry.id, entry];
  }));
  return {
    get: function (id) {
      return byId.get(id);
    },
    list: function () {
      return Array.from(byId.values());
    },
    archivedSessionIds: archived
  };
}

/** Install the plugin on a context and pull the two route handlers out. */
function mount(options) {
  const ctx = makeContext(options);
  host.apply(ctx);
  const routes = ctx.captured.routes;
  const session = routes.find(function (route) {
    return route.path === host.ROUTE_PATH;
  });
  const workspace = routes.find(function (route) {
    return route.path === host.WORKSPACE_ROUTE_PATH;
  });
  assert.ok(session, "session delete route registered");
  assert.ok(workspace, "workspace delete route registered");
  return { ctx: ctx, session: session.handler, workspace: workspace.handler, globals: ctx.captured.globals };
}

test("workspaceRootsOf: explicit list wins, then single root, then DSH home drive plus every registered drive", function () {
  assert.deepEqual(host.workspaceRootsOf({ SESSION_TRASH_WORKSPACE_ROOTS: "D:\\a; D:\\b ;bad" }, "C:\\h"), ["D:\\a", "D:\\b"]);
  assert.deepEqual(host.workspaceRootsOf({ SESSION_TRASH_WORKSPACE_ROOT: "E:\\work" }, "C:\\h"), ["E:\\work"]);
  const fallback = host.workspaceRootsOf({}, "C:\\Users\\x\\.dsh");
  assert.deepEqual(Array.from(fallback), ["C:\\"]);
  // A workspace on a drive other than the DSH home drive must still be inside an
  // approved root, otherwise every delete on that drive fails as outside-root.
  const registered = host.workspaceRootsOf({}, "C:\\Users\\x\\.dsh", [
    "D:\\3333",
    "C:\\Users\\x\\projects\\alpha",
    "D:\\other\\beta",
    "E:\\work\\gamma",
    "not\\absolute"
  ]);
  assert.deepEqual(Array.from(registered), ["C:\\", "D:\\", "E:\\"]);
  // The roots are drives, never a registered directory itself.
  assert.equal(registered.includes("D:\\3333"), false);
  assert.equal(host.withinRoot("D:\\", "D:\\3333"), true);
  assert.equal(host.isFilesystemRoot("D:\\3333"), false);
});

test("registryPathsOf lists every absolute workspace path of the live registry", function () {
  const registry = makeRegistry([
    { id: "ws-1", path: "D:\\3333" },
    { id: "ws-2", path: "C:\\Users\\x\\projects\\alpha" },
    { id: "ws-3", path: "relative" },
    { id: "ws-4", path: "" },
    { id: "ws-5" }
  ]);
  assert.deepEqual(Array.from(host.registryPathsOf(registry)), [
    "D:\\3333",
    "C:\\Users\\x\\projects\\alpha"
  ]);
  assert.deepEqual(Array.from(host.registryPathsOf(null)), []);
  assert.deepEqual(Array.from(host.registryPathsOf({})), []);
});

test("isFilesystemRoot / withinRoot / samePath", function () {
  assert.equal(host.isFilesystemRoot("D:\\"), true);
  assert.equal(host.isFilesystemRoot("D:\\proj"), false);
  assert.equal(host.withinRoot("D:\\root", "D:\\root\\child"), true);
  assert.equal(host.withinRoot("D:\\root", "D:\\root2"), false);
  assert.equal(host.samePath("D:\\A\\b\\", "d:/a/B"), true);
  assert.equal(host.samePath("D:\\A", "D:\\B"), false);
});

test("deleteSessionData removes both whitelisted targets and reports them", async function () {
  const home = await tempRoot("st-home-");
  try {
    const directory = await plantSession(home, "group-one", SESSION_A);
    const cache = await plantCache(home, SESSION_A);
    const other = await plantSession(home, "group-one", SESSION_B);
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    assert.equal(result.removed, true);
    assert.equal(result.complete, true);
    assert.equal(result.failures.length, 0);
    assert.equal(result.paths.length, 2);
    assert.equal(await exists(directory), false);
    assert.equal(await exists(cache), false);
    assert.equal(await exists(other), true, "another session survives");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("session ids use the prefixed directory name but the bare projection file name", async function () {
  const home = await tempRoot("st-home-");
  try {
    const uuid = "12345678-90ab-cdef-1234-567890abcdef";
    assert.equal(host.isSessionId("session-" + uuid), true, "the registry form is canonical");
    assert.equal(host.isSessionId(uuid), true, "a bare uuid is tolerated");
    assert.equal(host.isSessionId("session-../../escape"), false);
    assert.equal(host.sessionDirectoryNameOf(uuid), "session-" + uuid);
    assert.equal(host.sessionDirectoryNameOf("session-" + uuid), "session-" + uuid);
    assert.equal(host.projectionFileOf(home, "session-" + uuid), join(home, "storages", "session_projcache", "sessions", uuid + ".json"));

    const directory = await plantSession(home, "group-one", "session-" + uuid);
    const cache = await plantCache(home, "session-" + uuid);
    const result = await host.deleteSessionData({ home: home, sessionId: uuid, archived: true });
    assert.equal(result.removed, true);
    assert.equal(result.complete, true);
    assert.equal(await exists(directory), false, "the session-<uuid> directory is removed");
    assert.equal(await exists(cache), false, "the <uuid>.json cache is removed");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("deleteSessionData reports an unexpected cache slot instead of claiming success", async function () {
  const home = await tempRoot("st-home-");
  try {
    const directory = await plantSession(home, "group-one", SESSION_A);
    // A directory in place of the cache file: the plugin cannot delete it as a
    // file, and it must not answer "complete" while leaving it on disk.
    const slot = join(home, "storages", "session_projcache", "sessions", SESSION_A.replace(/^session-/, "") + ".json");
    await mkdir(slot, { recursive: true });
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    assert.equal(result.removed, true, "the session directory was still deleted");
    assert.equal(result.complete, false, "a path left behind is not a complete deletion");
    assert.equal(result.missing, false);
    assert.equal(result.failures.length, 1);
    assert.equal(result.failures[0].kind, "projection-cache");
    assert.equal(result.failures[0].error, "unexpected-kind");
    assert.equal(await exists(directory), false);
    assert.equal(await exists(slot), true, "the unexpected slot is left untouched, not half-deleted");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("deleteSessionData finds a session directory whose name ends with a space", async function () {
  const home = await tempRoot("st-home-");
  try {
    // Composing the path from the id misses this spelling; the scanner has to
    // read the project directory and compare names.
    const directory = join(home, "sessions", "group-one", SESSION_A + " ");
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, "session.jsonl"), "{}\n", "utf8");
    const cache = await plantCache(home, SESSION_A);
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    assert.equal(result.removed, true);
    assert.equal(result.complete, true);
    assert.equal(await exists(directory), false, "the real directory goes, whatever its spelling");
    assert.equal(await exists(cache), false);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("deleteSessionData deletes only the exact spelling and leaves a second look-alike directory", async function () {
  const home = await tempRoot("st-home-");
  try {
    // On this platform `session-<uuid>` and `session-<uuid>.` are two distinct
    // real directories. One click must not delete both: the exact spelling wins.
    const exact = await plantSession(home, "group-one", SESSION_A);
    const lookalike = await plantSession(home, "group-one", SESSION_A + ".");
    const cache = await plantCache(home, SESSION_A);
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    assert.equal(result.complete, true);
    assert.equal(await exists(exact), false, "the canonical directory is deleted");
    assert.equal(await exists(lookalike), true, "the look-alike directory is not touched");
    assert.equal(await exists(cache), false, "the cache file is deleted");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("deleteSessionData refuses to guess between two look-alike directories", async function () {
  const home = await tempRoot("st-home-");
  try {
    const dotted = await plantSession(home, "group-one", SESSION_A + ".");
    const spaced = await plantSession(home, "group-one", SESSION_A + " ");
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    assert.equal(result.removed, false, "an ambiguous scan removes nothing");
    assert.equal(result.complete, false);
    // One problem per ambiguous candidate, so the report names each spelling
    // that blocked the delete instead of a single opaque line.
    assert.equal(result.failures.length, 2);
    assert.deepEqual(
      result.failures.map((failure) => failure.error),
      ["ambiguous-name", "ambiguous-name"]
    );
    assert.equal(await exists(dotted), true);
    assert.equal(await exists(spaced), true);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("deleteSessionData counts look-alike candidates across every project", async function () {
  const home = await tempRoot("st-home-");
  try {
    const dotted = await plantSession(home, "group-one", SESSION_A + ".");
    const spaced = await plantSession(home, "group-two", SESSION_A + " ");
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    // Each project directory holds exactly one loose spelling. Judged one
    // directory at a time both looked safe, and the delete step — which is
    // global — removed both real directories for one session.
    assert.equal(result.removed, false, "two loose spellings in different projects remove nothing");
    assert.equal(result.complete, false);
    assert.equal(result.failures.length, 2);
    assert.deepEqual(
      result.failures.map((failure) => failure.error),
      ["ambiguous-name", "ambiguous-name"]
    );
    assert.equal(await exists(dotted), true);
    assert.equal(await exists(spaced), true);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("deleteSessionData refuses to fall back when the exact name is not a directory", async function () {
  const home = await tempRoot("st-home-");
  try {
    // A plain file carrying the session's own name sits where the session
    // directory would be. The look-alike in another project must not be adopted:
    // guessing would delete a directory that may belong to something else.
    await mkdir(join(home, "sessions"), { recursive: true });
    await writeFile(join(home, "sessions", SESSION_A), "not a directory\n");
    const lookalike = await plantSession(home, "group-two", SESSION_A + ".");
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    assert.equal(result.removed, false, "nothing is deleted when the exact name is taken by a file");
    assert.equal(result.complete, false);
    assert.deepEqual(
      result.failures.map((failure) => failure.error),
      ["unexpected-kind"]
    );
    assert.equal(await exists(lookalike), true, "the look-alike is left alone");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("deleteSessionData refuses a look-alike when a project entry is a link", async function () {
  const home = await tempRoot("st-home-");
  const elsewhere = await tempRoot("st-elsewhere-");
  try {
    await mkdir(join(home, "sessions"), { recursive: true });
    try {
      await symlink(elsewhere, join(home, "sessions", "group-link"), "junction");
    } catch (error) {
      // A host that forbids junctions cannot exercise this safeguard.
      return;
    }
    const lookalike = await plantSession(home, "group-two", SESSION_A + ".");
    const result = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: true });
    // A link in the sessions root may reach the exact directory, so the
    // look-alike is not adopted. Conservative on purpose: a stray link makes the
    // delete fail loudly instead of deleting by guess.
    assert.equal(result.removed, false);
    assert.equal(result.complete, false);
    assert.deepEqual(
      result.failures.map((failure) => failure.error),
      ["redirecting-link"]
    );
    assert.equal(await exists(lookalike), true);
  } finally {
    // Remove the tree that holds the junction while the junction target still
    // exists, then the target: removing the target first turned the junction
    // into a dangling one, and this platform then refused to remove the parent
    // with ENOTEMPTY, leaving junk in %TEMP% and failing the test on cleanup.
    await removeTree(home);
    await removeTree(elsewhere);
  }
});

test("deleteSessionData rejects non-canonical ids, non-archived sessions and unknown sessions", async function () {
  const home = await tempRoot("st-home-");
  try {
    const directory = await plantSession(home, "group-one", SESSION_A);
    const cache = await plantCache(home, SESSION_A);
    const traversal = await host.deleteSessionData({ home: home, sessionId: "../../shadow", archived: true });
    assert.equal(traversal.removed, false);
    assert.equal(traversal.error, "invalid-session-id");
    const invalidHome = await host.deleteSessionData({ home: "relative/home", sessionId: SESSION_A, archived: true });
    assert.equal(invalidHome.removed, false);
    assert.equal(invalidHome.error, "invalid-home");
    const denied = await host.deleteSessionData({ home: home, sessionId: SESSION_A, archived: false });
    assert.equal(denied.removed, false);
    assert.equal(denied.error, "not-archived");
    const unknown = await host.deleteSessionData({ home: home, sessionId: SESSION_B, archived: true });
    // An archive entry whose files are already gone is not a deletion: nothing
    // was removed, so the result must say so instead of claiming success.
    assert.equal(unknown.removed, false, "a session without files on disk was not removed");
    assert.equal(unknown.missing, true, "the host reports that there was nothing to remove");
    assert.equal(unknown.paths.length, 0);
    assert.equal(await exists(directory), true);
    assert.equal(await exists(cache), true);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test("session route: method, token, body and archive admission", async function () {
  const home = await tempRoot("st-home-");
  try {
    process.env.DSH_HOME = home;
    await plantSession(home, "group-one", SESSION_A);
    const mounted = mount({ registry: makeRegistry([], [SESSION_A]) });
    const global = mounted.globals.find(function (entry) {
      return entry.name === host.BROWSER_GLOBAL;
    });
    assert.ok(global, "browser global injected");
    const token = global.value.token;
    assert.equal(global.value.path, host.ROUTE_PATH);
    assert.equal(global.value.workspacePath, host.WORKSPACE_ROUTE_PATH);
    assert.ok(Array.isArray(global.value.allowedRoots));

    const get = await invoke(mounted.session, { method: "GET" });
    assert.equal(get.status, 405);
    const noToken = await invoke(mounted.session, { body: { sessionId: SESSION_A } });
    assert.equal(noToken.status, 401);
    const badJson = await invoke(mounted.session, { headers: { [host.TOKEN_HEADER]: token }, body: "{nope" });
    assert.equal(badJson.status, 400);
    const badId = await invoke(mounted.session, { headers: { [host.TOKEN_HEADER]: token }, body: { sessionId: "nope" } });
    assert.equal(badId.status, 400);
    const notArchived = await invoke(mounted.session, {
      headers: { [host.TOKEN_HEADER]: token },
      body: { sessionId: SESSION_B }
    });
    assert.equal(notArchived.status, 409);
    assert.equal(await exists(join(home, "sessions", "group-one", SESSION_A)), true, "refused request deleted nothing");
    const ok = await invoke(mounted.session, { headers: { [host.TOKEN_HEADER]: token }, body: { sessionId: SESSION_A } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.removed, true);
    assert.equal(await exists(join(home, "sessions", "group-one", SESSION_A)), false);
  } finally {
    delete process.env.DSH_HOME;
    await rm(home, { recursive: true, force: true });
  }
});

test("session route answers 503 when the host archive set is unreadable", async function () {
  const mounted = mount({ registry: makeRegistry([], undefined) });
  const global = mounted.globals.find(function (entry) {
    return entry.name === host.BROWSER_GLOBAL;
  });
  const result = await invoke(mounted.session, {
    headers: { [host.TOKEN_HEADER]: global.value.token },
    body: { sessionId: SESSION_A }
  });
  assert.equal(result.status, 503);
});

test("workspaceDeleteCheck refuses everything that is not the registered directory under a root", async function () {
  const base = await tempRoot("st-ws-");
  try {
    const root = join(base, "root");
    const home = join(base, "home");
    const workspace = join(root, "project");
    await mkdir(workspace, { recursive: true });
    await mkdir(join(home, ".dsh"), { recursive: true });
    const ok = await host.workspaceDeleteCheck({ directory: workspace, registryPath: workspace, roots: [root], dshHome: home });
    assert.equal(ok.ok, true);
    const mismatch = await host.workspaceDeleteCheck({
      directory: workspace,
      registryPath: join(root, "other"),
      roots: [root],
      dshHome: home
    });
    assert.equal(mismatch.ok, false);
    assert.equal(mismatch.error, "workspace-mismatch");
    const outside = await host.workspaceDeleteCheck({ directory: workspace, registryPath: workspace, roots: [join(base, "elsewhere")], dshHome: home });
    assert.equal(outside.ok, false);
    assert.equal(outside.error, "outside-root");
    const nested = await host.workspaceDeleteCheck({
      directory: join(workspace, "deep"),
      registryPath: join(workspace, "deep"),
      roots: [join(base, "elsewhere")],
      dshHome: home
    });
    assert.equal(nested.ok, false);
    assert.ok(nested.error === "outside-root" || nested.error === "missing-directory", "a path outside every root never passes");
    // A workspace nested below a root stays deletable: real workspaces do not
    // live directly on a drive root.
    const deep = join(root, "team", "alpha");
    await mkdir(deep, { recursive: true });
    const deepOk = await host.workspaceDeleteCheck({ directory: deep, registryPath: deep, roots: [root], dshHome: home });
    assert.equal(deepOk.ok, true);
    // `..` inside the registered path is resolved before the comparison.
    const dotted = join(root, "team", "alpha", "..", "alpha");
    const dottedOk = await host.workspaceDeleteCheck({ directory: dotted, registryPath: dotted, roots: [root], dshHome: home });
    assert.equal(dottedOk.ok, true);
    // A link that only points into a root is not a workspace inside that root.
    const linkOutside = join(base, "linked-outside");
    await mkdir(linkOutside, { recursive: true });
    const linkInside = join(root, "linked-inside");
    let linkMade = true;
    try {
      await symlink(linkOutside, linkInside, "junction");
    } catch (error) {
      linkMade = false;
    }
    if (linkMade) {
      const linked = await host.workspaceDeleteCheck({ directory: linkInside, registryPath: linkInside, roots: [root], dshHome: home });
      assert.equal(linked.ok, false, "a link is never admitted for removal");
      assert.ok(
        linked.error === "not-a-directory" || linked.error === "outside-root",
        "a link is refused before anything is removed, got " + linked.error
      );
      // Registered path outside every root while its target lives inside one:
      // the link itself is what the host would remove, so it stays refused.
      const pointingIn = join(base, "link-into-root");
      await symlink(deep, pointingIn, "junction");
      const linkedRoot = await host.workspaceDeleteCheck({ directory: pointingIn, registryPath: pointingIn, roots: [root], dshHome: home });
      assert.equal(linkedRoot.ok, false, "a failing check never admits a link");
      assert.equal(linkedRoot.error, "outside-root");
    }
    const driveRoot = await host.workspaceDeleteCheck({
      directory: "D:\\",
      registryPath: "D:\\",
      roots: ["D:\\"],
      dshHome: home
    });
    assert.equal(driveRoot.ok, false);
    const protectedHome = await host.workspaceDeleteCheck({
      directory: home,
      registryPath: home,
      roots: [dirname(home)],
      dshHome: home
    });
    assert.equal(protectedHome.ok, false);
    assert.equal(protectedHome.error, "protected-root");
    const holdsHome = await host.workspaceDeleteCheck({
      directory: dirname(home),
      registryPath: dirname(home),
      roots: [dirname(dirname(home))],
      dshHome: home
    });
    assert.equal(holdsHome.ok, false);
    assert.equal(holdsHome.error, "protected-root");
    const missing = await host.workspaceDeleteCheck({
      directory: join(root, "gone"),
      registryPath: join(root, "gone"),
      roots: [root],
      dshHome: home
    });
    assert.equal(missing.ok, false);
    assert.equal(missing.error, "missing-directory");
    const file = join(root, "plain.txt");
    await writeFile(file, "x", "utf8");
    const notDirectory = await host.workspaceDeleteCheck({ directory: file, registryPath: file, roots: [root], dshHome: home });
    assert.equal(notDirectory.ok, false);
    assert.equal(notDirectory.error, "not-a-directory");
    assert.equal(await exists(workspace), true, "checks never delete");
  } finally {
    await removeTree(base);
  }
});

test("workspace route deletes the registered directory and stays inside the guards", async function () {
  const base = await tempRoot("st-ws-");
  const previousRoots = process.env.SESSION_TRASH_WORKSPACE_ROOTS;
  const previousHome = process.env.DSH_HOME;
  try {
    const root = join(base, "root");
    const home = join(base, "home");
    const workspace = join(root, "project");
    await mkdir(join(workspace, "nested"), { recursive: true });
    await writeFile(join(workspace, "nested", "file.txt"), "x", "utf8");
    await mkdir(home, { recursive: true });
    const elsewhere = join(base, "elsewhere");
    await mkdir(elsewhere, { recursive: true });
    await writeFile(join(elsewhere, "keep.txt"), "keep", "utf8");
    process.env.SESSION_TRASH_WORKSPACE_ROOTS = root;
    process.env.DSH_HOME = home;
    const registry = makeRegistry(
      [
        { id: WORKSPACE_ID, path: workspace },
        { id: "ws-outside", path: elsewhere }
      ],
      []
    );
    const mounted = mount({ registry: registry });
    const global = mounted.globals.find(function (entry) {
      return entry.name === host.BROWSER_GLOBAL;
    });
    const token = global.value.token;
    assert.deepEqual(global.value.allowedRoots, [root]);
    assert.equal(global.value.workspacePath, host.WORKSPACE_ROUTE_PATH);

    const unknown = await invoke(mounted.workspace, { headers: { [host.TOKEN_HEADER]: token }, body: { workspaceId: "nope" } });
    assert.equal(unknown.status, 409);
    const noToken = await invoke(mounted.workspace, { body: { workspaceId: WORKSPACE_ID } });
    assert.equal(noToken.status, 401);
    const badBody = await invoke(mounted.workspace, { headers: { [host.TOKEN_HEADER]: token }, body: "{not json" });
    assert.equal(badBody.status, 400);
    const wrongMethod = await invoke(mounted.workspace, { method: "GET", headers: { [host.TOKEN_HEADER]: token } });
    assert.equal(wrongMethod.status, 405);
    const symlinkEscape = join(root, "link-elsewhere");
    let linkMade = true;
    try {
      await symlink(elsewhere, symlinkEscape, "junction");
    } catch (error) {
      linkMade = false;
    }
    // 'ws-outside' is registered on this drive: the drive root the registry
    // contributes admits it, which is the whole point of the drive-root change.
    // Exemption from one guard must never mean exemption from every guard.
    const outside = await invoke(mounted.workspace, { headers: { [host.TOKEN_HEADER]: token }, body: { workspaceId: "ws-outside" } });
    assert.equal(outside.status, 200);
    assert.equal(outside.body.removed, true);
    assert.equal(await exists(elsewhere), false);
    // A registered workspace gone from disk is already satisfied, not an error.
    const dir = join(root, "vanished");
    const vanishedRegistry = makeRegistry([{ id: "ws-gone", path: dir }], []);
    const vanishedMount = mount({ registry: vanishedRegistry });
    const vanished = await invoke(vanishedMount.workspace, {
      headers: { [host.TOKEN_HEADER]: vanishedMount.globals[0].value.token },
      body: { workspaceId: "ws-gone" }
    });
    assert.equal(vanished.status, 200);
    assert.equal(vanished.body.removed, false);
    assert.equal(vanished.body.error, "missing-directory");
    // The drive root itself is never a deletable target, registered or not.
    const atRoot = makeRegistry([{ id: "ws-root", path: parse(root).root }], []);
    const atRootMount = mount({ registry: atRoot });
    const atRootResult = await invoke(atRootMount.workspace, {
      headers: { [host.TOKEN_HEADER]: atRootMount.globals[0].value.token },
      body: { workspaceId: "ws-root" }
    });
    assert.equal(atRootResult.status, 500);
    assert.equal(atRootResult.body.error, "protected-root", "the drive root is protected even when it is a registered path");
    // A registered workspace on this drive is admitted by the drive root the
    // registry contributes, even though the explicit root list does not name it.
    const onDrive = join(parse(base).root, "session-trash-test-" + process.pid + "-" + Date.now(), "proj");
    const driveRegistry = makeRegistry([
      { id: "ws-drive", path: onDrive },
      { id: WORKSPACE_ID, path: workspace }
    ], []);
    const driveMount = mount({ registry: driveRegistry });
    const driveToken = driveMount.globals[0].value.token;
    const onDriveResult = await invoke(driveMount.workspace, {
      headers: { [host.TOKEN_HEADER]: driveToken },
      body: { workspaceId: "ws-drive" }
    });
    assert.notEqual(onDriveResult.body.error, "outside-root", "a workspace on the drive is inside the drive root");
    assert.equal(onDriveResult.body.error, "missing-directory", "admission stops at the missing directory");
    const unknownAgain = await invoke(driveMount.workspace, {
      headers: { [host.TOKEN_HEADER]: driveToken },
      body: { workspaceId: "gone" }
    });
    assert.equal(unknownAgain.status, 409);
    if (linkMade) {
      // Whether this platform reports a junction as a symbolic link is measured,
      // never assumed: the expectation is derived from the lstat result. Either
      // way the guard must refuse the link and leave the target untouched.
      const escapedTarget = join(base, "escape-target");
      await mkdir(escapedTarget, { recursive: true });
      await writeFile(join(escapedTarget, "keep.txt"), "keep", "utf8");
      const linkOutside = join(base, "link-outside");
      await symlink(escapedTarget, linkOutside, "junction");
      const linkIsLink = (await lstat(linkOutside)).isSymbolicLink();
      assert.equal(await host.isRedirectingLink(linkOutside), true, "a junction is a redirecting link whatever lstat reports");
      // The explicit root list wins over derivation (there is no env var here
      // beyond the test's own explicit root), so the drive roots are observed on
      // the derived configuration instead.
      const driveRoots = host.workspaceRootsOf({}, home, [linkOutside]);
      assert.ok(driveRoots.indexOf(parse(base).root) >= 0, "the registered drives are approved roots");
      const escapedCheck = await host.workspaceDeleteCheck({
        directory: linkOutside,
        registryPath: linkOutside,
        roots: driveRoots.concat([root]),
        dshHome: home
      });
      if (parse(escapedTarget).root === parse(base).root) {
        // Same drive: the drive root alone would admit it, so approval must come
        // from a root that actually contains the registered path.
        const narrow = await host.workspaceDeleteCheck({
          directory: linkOutside,
          registryPath: linkOutside,
          roots: [root],
          dshHome: home
        });
        assert.equal(narrow.ok, false, "a tree outside the approved root is never admitted");
        assert.equal(narrow.error, "outside-root");
        const wide = await host.workspaceDeleteCheck({
          directory: linkOutside,
          registryPath: linkOutside,
          roots: [parse(base).root],
          dshHome: home
        });
        assert.equal(wide.ok, false, "a link is never a deletable workspace");
        assert.equal(wide.error, "not-a-directory", "a link is refused as a link even when lstat calls it a directory");
      } else {
        assert.equal(escapedCheck.ok, false, "a link to another drive is never admitted");
        assert.equal(escapedCheck.error, "outside-root");
      }
      assert.equal(await exists(join(escapedTarget, "keep.txt")), true, "nothing was removed");
    }
    const ok = await invoke(mounted.workspace, { headers: { [host.TOKEN_HEADER]: token }, body: { workspaceId: WORKSPACE_ID } });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.removed, true);
    assert.equal(await exists(workspace), false);
  } finally {
    if (previousRoots === undefined) delete process.env.SESSION_TRASH_WORKSPACE_ROOTS;
    else process.env.SESSION_TRASH_WORKSPACE_ROOTS = previousRoots;
    if (previousHome === undefined) delete process.env.DSH_HOME;
    else process.env.DSH_HOME = previousHome;
    await removeTree(base);
  }
});

test("package manifest declares the bundle, the client half and every runtime file", async function () {
  const manifest = JSON.parse(await readFile(join(pluginDir, "package.json"), "utf8"));
  assert.equal(manifest.name, "@local/session-trash");
  // The plugin ships as a public repository, so the manifest must not be private
  // and must carry the license the repository ships.
  assert.equal(manifest.private, false);
  assert.equal(manifest.license, "MIT");
  assert.equal(manifest.type, "module");
  assert.equal(manifest.dsh.bundle.patch, "./cordis.patch.yml");
  assert.equal(manifest.dsh.client.platform, "web");
  assert.equal(manifest.exports["./client"], "./lib/client.js");
  for (const file of ["lib/index.js", "lib/client.js", "locale/zh.json", "locale/en.json", "cordis.patch.yml", "icon.svg", "README.md"]) {
    assert.ok(manifest.files.indexOf(file) >= 0, "files covers " + file);
  }
  const patch = await readFile(join(pluginDir, "cordis.patch.yml"), "utf8");
  assert.ok(patch.indexOf("id: session-trash") >= 0);
  assert.ok(patch.indexOf("@local/session-trash") >= 0);
});

/** A context shaped like the real Cordis host, which throws on service access without `inject`. */
function makeCordisLikeContext() {
  const captured = { routes: [], globals: [], deps: null, disposers: [] };
  const web = {
    webServer: {
      register: function (entry) {
        captured.routes.push(entry);
        return function () {};
      }
    },
    on: function (event, handler) {
      if (event === "webserver/index-inject") {
        const table = [];
        handler(table);
        captured.globals.push.apply(captured.globals, table);
      }
      return function () {};
    },
    effect: function (factory, label) {
      const dispose = factory();
      captured.disposers.push({ label: label, dispose: dispose });
      return dispose;
    }
  };
  const ctx = {
    captured: captured,
    logger: { info: function () {}, warn: function () {}, debug: function () {}, error: function () {} },
    get: function () {
      return undefined;
    },
    inject: function (deps, callback) {
      captured.deps = deps;
      if (deps.indexOf("webServer") >= 0) callback(web);
    }
  };
  Object.defineProperty(ctx, "workspaceRegistry", {
    get: function () {
      throw new Error('cannot get property "workspaceRegistry" without inject');
    }
  });
  return ctx;
}

test("apply never reads an un-injected service property and still registers both routes", function () {
  const ctx = makeCordisLikeContext();
  assert.doesNotThrow(function () {
    host.apply(ctx);
  }, "a Cordis context that throws on service property access must not abort apply");
  const paths = ctx.captured.routes.map(function (route) {
    return route.path;
  });
  assert.deepEqual(paths, [host.ROUTE_PATH, host.WORKSPACE_ROUTE_PATH]);
  assert.equal(ctx.captured.globals.length, 1, "the browser token is injected");
  assert.equal(typeof ctx.captured.globals[0].value.token, "string");
  assert.ok(ctx.captured.globals[0].value.allowedRoots.length >= 1, "a minimal hint still names the home drive");
});

test("the browser hint is rebuilt from the live registry after boot", function () {
  const entry = { id: WORKSPACE_ID, path: "Q:\\boot-time-unknown\\workspace" };
  const mounted = mount({ registry: makeRegistry([entry], []) });
  const hint = mounted.globals[0].value;
  assert.ok(hint.allowedRoots.indexOf(parse(entry.path).root) >= 0, "the hint names the drive the registry publishes");
});


test("sessionStatusOf treats a partial removal as a failure", function () {
  assert.equal(host.sessionStatusOf({ removed: true, complete: true }), 200);
  assert.equal(host.sessionStatusOf({ removed: false, missing: true, complete: true }), 200);
  assert.equal(
    host.sessionStatusOf({ removed: true, complete: false, failures: [{ error: "EPERM" }] }),
    500,
    "a half-deleted session must not be reported as a success"
  );
  assert.equal(host.sessionStatusOf({ removed: false, missing: false, complete: false }), 500);
});