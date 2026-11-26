/**
 * Client-half tests for `@local/session-trash`.
 *
 * Run: node D:\Plugin\tests\client.test.js
 *
 * The Client half is loaded exactly the way the Web client loads it (a fake
 * `window.__ModuleLoader__`), rendered with the real React 18 kept in
 * `.tools/node_modules`, and driven through the behaviours the rework is about:
 * the acknowledgement input, the 30-day memory, the two separate dialogs, and
 * the split between whole-workspace and loose selections.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import vm from "node:vm";

const here = dirname(fileURLToPath(import.meta.url));
const workspace = join(here, "..");
const clientPath = join(workspace, "plugins", "session-trash", "lib", "client.js");

/**
 * React is resolved from the dev-only `.tools` directory when this workspace has
 * one, and otherwise from the repository root's own dependencies (a checkout of
 * the published repository only has the latter, installed by `npm install`).
 */
function requireReact() {
  const candidates = [join(workspace, ".tools", "package.json"), join(workspace, "package.json")];
  let lastError = null;
  for (const anchor of candidates) {
    try {
      createRequire(anchor).resolve("react");
      return createRequire(anchor);
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    "React is not installed. Run `npm install` at the repository root (dev dependencies). Last error: " +
      (lastError && lastError.message)
  );
}

const toolsRequire = requireReact();
const React = toolsRequire("react");
const TestRenderer = toolsRequire("react-test-renderer");
const { act } = TestRenderer;

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const SESSION_A = "11111111-1111-1111-1111-111111111111";
const SESSION_B = "22222222-2222-2222-2222-222222222222";
const SESSION_C = "33333333-3333-3333-3333-333333333333";
const SESSION_D = "44444444-4444-4444-4444-444444444444";
const WS_ONE = "ws-one";
const WS_TWO = "ws-two";
const PHRASE = "本人已阅读并理解上述告知";

/** In-memory localStorage double. */
function makeStorage() {
  const map = new Map();
  return {
    map: map,
    getItem: function (key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem: function (key, value) {
      map.set(key, String(value));
    },
    removeItem: function (key) {
      map.delete(key);
    }
  };
}

/**
 * A list double: `getSnapshot` plus a real subscriber set, so the subscription
 * path is exercised rather than stubbed.
 */
function makeList(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: function () {
      return snapshot;
    },
    subscribe: function (listener) {
      listeners.add(listener);
      return function () {
        listeners.delete(listener);
      };
    },
    set: function (next) {
      snapshot = next;
      listeners.forEach(function (listener) {
        listener();
      });
    },
    listeners: listeners
  };
}

/** Host-side service double shared by every case. */
function makeServer() {
  const calls = { sessions: [], workspaces: [], restores: [], workspaceAt: [] };
  let clock = 0;
  const workspaces = [
    { workspaceId: WS_ONE, title: "项目甲", path: "D:\\Work\\alpha" },
    { workspaceId: WS_TWO, title: "项目乙", path: "D:\\Work\\beta" }
  ];
  const sessions = [
    { id: SESSION_A, title: "甲-一", cwd: "D:\\Work\\alpha", running: false },
    { id: SESSION_B, title: "甲-二", cwd: "D:\\Work\\alpha", running: false },
    { id: SESSION_C, title: "乙-一", cwd: "D:\\Work\\beta", running: false },
    { id: SESSION_D, title: "乙-二", cwd: "D:\\Work\\beta", running: false }
  ];
  const byId = {};
  sessions.forEach(function (row) {
    byId[row.id] = row;
  });
  return {
    calls: calls,
    workspaces: workspaces,
    sessionList: makeList({ byId: byId, items: sessions.slice() }),
    workspaceList: makeList({ items: workspaces.slice(), archivedSessionIds: [] }),
    archiveOne: function (id) {
      calls.sessions.push(id);
      return Promise.resolve();
    },
    unarchiveOne: function (id) {
      calls.restores.push(id);
      return Promise.resolve();
    },
    deleteWorkspace: function (id) {
      calls.workspaces.push(id);
      calls.workspaceAt.push(clock);
      return Promise.resolve();
    },
    /** Monotonic stamp shared with the fake fetch so ordering is assertable. */
    tick: function () {
      clock += 1;
      return clock;
    }
  };
}

/**
 * Load the Client half in a sandbox wired to real React and a fake browser, then
 * apply it to a host context double.
 */
async function loadClient(options) {
  const source = await readFile(clientPath, "utf8");
  const storage = options.storage || makeStorage();
  const fetched = [];
  const sandbox = {
    console: { log: function () {}, warn: function () {}, error: console.error },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout
  };
  sandbox.window = {
    innerWidth: 1400,
    innerHeight: 900,
    localStorage: storage,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    fetch: function (path, init) {
      fetched.push({
        path: path,
        body: init && init.body ? JSON.parse(init.body) : null,
        headers: init && init.headers,
        at: options.tick ? options.tick() : fetched.length + 1
      });
      const payload = options.server ? options.server(path, init) : { status: 200, body: { removed: true } };
      return Promise.resolve({
        ok: payload.status >= 200 && payload.status < 300,
        status: payload.status,
        json: function () {
          return Promise.resolve(payload.body);
        }
      });
    }
  };
  sandbox.document = {
    body: null,
    style: null,
    head: { appendChild: function () {} },
    createElement: function () {
      return { style: {}, setAttribute: function () {} };
    },
    getElementById: function () {
      return null;
    },
    addEventListener: function () {},
    removeEventListener: function () {},
    querySelector: function () {
      return null;
    }
  };
  sandbox.navigator = {};
  let plugin = null;
  sandbox.window.__ModuleLoader__ = {
    load: function (spec) {
      plugin = spec.factory(function (name) {
        if (name === "react") return React;
        if (name === "react-dom") return null;
        throw new Error("unexpected require(" + name + ")");
      });
    }
  };
  vm.runInNewContext(source, sandbox, { filename: "lib/client.js" });
  assert.ok(plugin, "client half registered itself on the module loader");

  const slots = [];
  const state = {
    sessions: { list: options.sessionList },
    uiWorkspace: { archiveSession: options.archiveOne, unarchiveSession: options.unarchiveOne },
    workspaces: { list: options.workspaceList, delete: options.deleteWorkspace },
    layout: {},
    dictionaries: {},
    locale: {
      bind: function () {
        return function (key, vars) {
          let text = state.dictionaries[key];
          if (text === undefined) return key;
          if (vars) {
            Object.keys(vars).forEach(function (name) {
              text = text.split("{" + name + "}").join(String(vars[name]));
            });
          }
          return text;
        };
      },
      subscribe: function () {
        return function () {};
      },
      register: function (namespace, dictionaries) {
        state.namespace = namespace;
        state.dictionaries = dictionaries.zh;
        state.english = dictionaries.en;
        return function () {};
      }
    },
    slots: {
      inject: function (point, factory) {
        if (typeof factory === "function") factory();
        return function () {};
      },
      register: function (spec, component) {
        slots.push({ spec: spec, component: component });
        return function () {};
      }
    },
    effect: function (factory) {
      return factory();
    }
  };
  plugin.apply(state);
  sandbox.window.__DSH_SESSION_TRASH__ = {
    token: "test-token",
    path: "/__session-trash/delete",
    workspacePath: "/__session-trash/workspace-delete",
    allowedRoots: Array.isArray(options.allowedRoots) ? options.allowedRoots : ["D:\\Work"]
  };
  return { plugin: plugin, sandbox: sandbox, state: state, slots: slots, storage: storage, fetched: fetched };
}

/** Pick the component one slot registered. */
function componentFor(client, slotName, id) {
  const entry = client.slots.find(function (candidate) {
    return candidate.spec.name === slotName && (id === undefined || candidate.spec.id === id);
  });
  assert.ok(entry, "slot " + slotName + (id ? "#" + id : "") + " registered");
  return entry.component;
}

/** Render one component. */
function render(component, props) {
  let renderer = null;
  act(function () {
    renderer = TestRenderer.create(React.createElement(component, props || {}));
  });
  return renderer;
}

/** Concatenate every text node below a node. */
function textOf(node) {
  const out = [];
  const walk = function (current) {
    if (current === null || current === undefined) return;
    if (typeof current === "string" || typeof current === "number") out.push(String(current));
    else if (Array.isArray(current)) current.forEach(walk);
    else if (current.children) current.children.forEach(walk);
  };
  walk(node);
  return out.join("");
}

/** First rendered button whose text contains a label. */
function buttonByText(renderer, label) {
  const buttons = renderer.root.findAll(function (node) {
    return node.type === "button" && textOf(node).indexOf(label) >= 0;
  });
  return buttons.length > 0 ? buttons[0] : null;
}

/** The acknowledgement text input. */
function ackInput(renderer) {
  const inputs = renderer.root.findAll(function (node) {
    return node.type === "input" && node.props["data-plugin"] === "session-trash";
  });
  return inputs.length > 0 ? inputs[0] : null;
}

/** Type into the acknowledgement input. */
function typeInto(renderer, value) {
  const input = ackInput(renderer);
  assert.ok(input, "acknowledgement input rendered");
  act(function () {
    input.props.onChange({ target: { value: value } });
  });
}

/** Build a client plus the two overlays rendered and ready to be driven. */
async function openDialogCase(targets, dialogKind) {
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [] });
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace,
    tick: server.tick
  });
  const Overlay = componentFor(client, "shell.overlay", "session-trash-dialog");
  const renderer = render(Overlay, {});
  if (dialogKind === "workspace") {
    act(function () {
      client.plugin.__test.openWorkspaceDialog(WS_ONE);
    });
  } else {
    act(function () {
      client.plugin.__test.openDeleteDialog(targets, "test", "");
    });
  }
  return { client: client, server: server, renderer: renderer };
}

test("the client half loads on the module loader and registers the five slots in order", async function () {
  const server = makeServer();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  assert.deepEqual(Array.from(client.plugin.inject), ["sessions", "uiWorkspace", "workspaces", "slots", "layout", "locale"]);
  const names = client.slots.map(function (entry) {
    return entry.spec.name + (entry.spec.id ? "#" + entry.spec.id : "");
  });
  assert.deepEqual(names, [
    "sidebar.workspaces.session.menu.item#session-trash-archive",
    "sidebar.panellist#session-trash",
    "main",
    "shell.overlay#session-trash-menu",
    "shell.overlay#session-trash-dialog"
  ]);
  assert.equal(client.slots[2].spec.key, "session-trash");
  assert.equal(client.state.dictionaries["delete.ackHint"], PHRASE);
  assert.equal(client.state.dictionaries["delete.ackNote"], "（有效期一个月）");
  assert.equal(client.state.dictionaries["ws.warn"], "⚠⚠ 此操作无法恢复，且会删除磁盘文件");
  assert.equal(client.state.dictionaries["delete.warn"], "⚠ 此操作无法恢复");
  assert.equal(client.state.dictionaries["delete.scope"], "删除范围：会话日志 + 投影缓存");
  assert.ok(client.state.dictionaries["panel.hint"].indexOf("不会删除") < 0, "the removed sentence stays removed");
  assert.ok(client.state.dictionaries["panel.badge"].length > 0);
});

test("the sidebar icon renders no badge", async function () {
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [SESSION_A, SESSION_C] });
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const Icon = componentFor(client, "sidebar.panellist");
  const renderer = render(Icon, {});
  const badges = renderer.root.findAll(function (node) {
    return typeof node.props.className === "string" && node.props.className.indexOf("st_badge") >= 0;
  });
  assert.equal(badges.length, 0, "no badge element is rendered");
});

test("delete dialog: warning, scope, copyable statement, note outside the input, disabled until the phrase matches", async function () {
  const { renderer, server } = await openDialogCase([{ sessionId: SESSION_C, workspaceId: "" }], "delete");
  const text = textOf(renderer.root);
  assert.ok(text.indexOf("⚠ 此操作无法恢复") >= 0, "red warning shown");
  assert.ok(text.indexOf("删除范围：会话日志 + 投影缓存") >= 0, "scope shown");
  assert.ok(text.indexOf(PHRASE) >= 0, "statement shown");
  assert.ok(text.indexOf("（有效期一个月）") >= 0, "validity reminder shown");
  assert.ok(text.indexOf("不会删除工作区") < 0, "the removed sentence is gone");

  const confirm = buttonByText(renderer, "彻底删除");
  assert.ok(confirm, "confirm button exists");
  assert.equal(confirm.props.disabled, true, "confirm is disabled before the phrase is typed");

  typeInto(renderer, "本人已阅读");
  assert.equal(buttonByText(renderer, "彻底删除").props.disabled, true, "a partial phrase does not unlock");
  typeInto(renderer, PHRASE);
  const unlocked = buttonByText(renderer, "彻底删除");
  assert.equal(unlocked.props.disabled, false, "the exact phrase unlocks the button");

  await act(async function () {
    unlocked.props.onClick();
    await Promise.resolve();
    await Promise.resolve();
  });
  assert.deepEqual(server.calls.workspaces, [], "a loose session never unregisters a workspace");
  assert.equal(server.workspaceList.getSnapshot().items.length, 2);
});

test("delete dialog: the 30-day memory skips the input and survives a re-render", async function () {
  const server = makeServer();
  const storage = makeStorage();
  storage.setItem("session-trash:delete-ack", String(Date.now()));
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace,
    storage: storage
  });
  const Overlay = componentFor(client, "shell.overlay", "session-trash-dialog");
  const renderer = render(Overlay, {});
  act(function () {
    client.plugin.__test.openDeleteDialog([{ sessionId: SESSION_C, workspaceId: "" }], "single", "");
  });
  assert.equal(ackInput(renderer), null, "no input inside the validity window");
  const text = textOf(renderer.root);
  assert.ok(text.indexOf("一个月内已确认过，可直接删除。") >= 0, text);
  assert.equal(buttonByText(renderer, "彻底删除").props.disabled, false, "delete is available immediately");

  act(function () {
    buttonByText(renderer, "重新输入确认").props.onClick();
  });
  assert.ok(ackInput(renderer), "the memory can be discarded for this dialog");
  assert.equal(buttonByText(renderer, "彻底删除").props.disabled, true);
  assert.equal(storage.getItem("session-trash:delete-ack"), null, "the stored stamp is removed");
});

test("workspace dialog is separate: double warning, name, path, count, no 'kept' block and no recycle-bin hint", async function () {
  const { renderer } = await openDialogCase(null, "workspace");
  const text = textOf(renderer.root);
  assert.ok(text.indexOf("删除工作区") >= 0);
  assert.ok(text.indexOf("⚠⚠ 此操作无法恢复，且会删除磁盘文件") >= 0, "double warning shown");
  assert.ok(text.indexOf("项目甲") >= 0, "workspace name shown");
  assert.ok(text.indexOf("D:\\Work\\alpha") >= 0, "workspace path shown");
  assert.ok(text.indexOf("该工作区共有 2 个对话") >= 0, "session count shown");
  assert.ok(text.indexOf("删除范围：该工作区的全部磁盘文件") >= 0, "the scope states the disk files are deleted");
  assert.ok(text.indexOf("删除范围：会话日志 + 投影缓存") < 0, "the session-only scope never describes a workspace delete");
  assert.ok(text.indexOf("将保留") < 0, "the removed 'kept' block is gone");
  assert.ok(text.indexOf("回收站") < 0, "no recycle-bin guidance");
  assert.ok(text.indexOf("彻底删除") < 0, "the session dialog is not reused");
});

test("workspace dialog unlocks only with the phrase and unregisters before deleting the directory", async function () {
  const { renderer, server, client } = await openDialogCase(null, "workspace");
  assert.equal(buttonByText(renderer, "删除工作区").props.disabled, true, "disabled before the phrase");
  typeInto(renderer, PHRASE);
  const confirmButtons = renderer.root.findAll(function (node) {
    return node.type === "button" && node.props.className === "st_btn st_btn_danger";
  });
  assert.equal(confirmButtons.length, 1);
  assert.equal(confirmButtons[0].props.disabled, false);
  await act(async function () {
    confirmButtons[0].props.onClick();
    await new Promise(function (r) { setTimeout(r, 20); });
    for (let round = 0; round < 12; round += 1) await Promise.resolve();
  });
  assert.deepEqual(Array.from(server.calls.workspaces), [WS_ONE], "the workspace registration is dropped once");
  const hits = client.fetched.filter(function (entry) {
    return entry.path === "/__session-trash/workspace-delete";
  });
  assert.equal(hits.length, 1, "the directory delete goes through the guarded route");
  assert.deepEqual(Object.keys(hits[0].body), ["workspaceId"]);
  assert.equal(hits[0].body.workspaceId, WS_ONE);
  // A finished delete keeps the dialog open with the outcome (and the restart
  // reminder), so the user can read what actually happened.
  assert.ok(buttonByText(renderer, "完成") !== null, "the dialog reports the outcome");
  const outcomeText = textOf(renderer.root);
  assert.ok(outcomeText.indexOf("已删除 1 个工作区") >= 0, "the workspace is reported deleted: " + outcomeText);
  // Every conversation of the workspace was moved to the bin before its files
  // were deleted: the host route only deletes read-in sessions.
  assert.deepEqual(Array.from(server.calls.sessions).sort(), [SESSION_A, SESSION_B].sort());
  const sessionDeletes = client.fetched.filter(function (entry) {
    return entry.path === "/__session-trash/delete";
  });
  assert.equal(sessionDeletes.length, 2, "both session logs go through the guarded route");
});

test("workspace dialog admits a workspace anywhere below a drive root instead of only its direct child", async function () {
  // The host injects the roots it approves; a workspace three levels below a
  // drive root is still inside it, so no unsafe warning may be shown.
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [] });
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace,
    allowedRoots: ["C:\\", "D:\\"]
  });
  const info = client.plugin.__test.hostWorkspaceInfo({ workspaceId: WS_ONE, title: "deep", path: "D:\\3333" });
  assert.equal(info.pathComplete, true, "a workspace directly on the drive is inside the drive root");
  const deep = client.plugin.__test.hostWorkspaceInfo({ workspaceId: WS_TWO, title: "deep", path: "D:\\Work\\team\\beta" });
  assert.equal(deep.pathComplete, true, "any depth below the root is admitted");
  const outside = client.plugin.__test.hostWorkspaceInfo({ workspaceId: WS_TWO, title: "x", path: "E:\\nowhere" });
  assert.equal(outside.pathComplete, false, "a drive that contributes no root stays unsafe");
  const Overlay = componentFor(client, "shell.overlay", "session-trash-dialog");
  const renderer = render(Overlay, {});
  act(function () {
    client.plugin.__test.openWorkspaceDialog(WS_ONE);
  });
  assert.ok(textOf(renderer.root).indexOf("不在允许删除的根目录下") < 0, "no false unsafe warning");
});

test("the phrase comparison ignores only rendering differences, never other text", async function () {
  const server = makeServer();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const match = client.plugin.__test.matchPhrase;
  assert.equal(match(PHRASE), true);
  assert.equal(match("  " + PHRASE + "  "), true, "surrounding spaces are ignored");
  assert.equal(match("本人已阅读并理解上述告知（有效期一个月）"), false, "the note is not part of the phrase");
  assert.equal(match("本人已阅读并理解上述告知书"), false);
  assert.equal(match(""), false);
  assert.equal(match(undefined), false);
});

test("the 30-day stamp expires after 30 days and is re-requested", async function () {
  const stamp = Date.now();
  const server = makeServer();
  const storage = makeStorage();
  storage.setItem("session-trash:delete-ack", String(stamp));
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace,
    storage: storage
  });
  const check = client.plugin.__test;
  assert.equal(check.ackWithin30Days(), true);
  assert.equal(check.ackDaysLeft() > 0, true);
  assert.equal(check.ackWithin30Days(stamp + 29 * 24 * 60 * 60 * 1000), true, "day 29 is still inside the window");
  assert.equal(check.ackWithin30Days(stamp + 30 * 24 * 60 * 60 * 1000 - 1), true, "the last millisecond is still inside");
  assert.equal(check.ackWithin30Days(stamp + 31 * 24 * 60 * 60 * 1000), false, "day 31 has expired");
  assert.equal(check.ackDaysLeft(stamp + 31 * 24 * 60 * 60 * 1000), 0);
  assert.equal(check.ackWithin30Days(stamp - 5000), false, "a stamp from the future is not honoured");
});

test("planDelete splits one whole workspace from loose selections and folds the workspace rows in", async function () {
  const server = makeServer();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const plan = client.plugin.__test.planDelete([
    { sessionId: SESSION_A, workspaceId: WS_ONE },
    { sessionId: SESSION_C, workspaceId: "" }
  ]);
  assert.equal(plan.workspaces.length, 1);
  assert.equal(plan.workspaces[0].workspaceId, WS_ONE);
  const ids = plan.workspaces[0].rows.map(function (row) {
    return row.id;
  });
  assert.deepEqual(Array.from(ids).sort(), [SESSION_A, SESSION_B].sort(), "the whole workspace brings its other sessions");
  assert.deepEqual(
    Array.from(plan.loose).map(function (row) {
      return row.id;
    }),
    [SESSION_C]
  );
  assert.equal(plan.looseOnly, false);
  const looseOnly = client.plugin.__test.planDelete([{ sessionId: SESSION_D, workspaceId: "" }]);
  assert.equal(looseOnly.looseOnly, true, "a lone session keeps the single-dialog form");
  assert.equal(looseOnly.workspaces.length, 0);
});

test("deleteReport reports partial outcomes truthfully instead of swallowing them", async function () {
  const server = makeServer();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const report = client.plugin.__test.deleteReport({
    done: 2,
    failures: ["permission denied"],
    workspaces: 0,
    workspaceFailures: []
  });
  assert.ok(report.indexOf("2") >= 0, report);
  assert.ok(report.indexOf("permission denied") >= 0, report);
  const all = client.plugin.__test.deleteReport({ done: 0, failures: ["boom"], workspaces: 0, workspaceFailures: [] });
  assert.ok(all.indexOf("boom") >= 0, all);
});

test("deleteReport never claims a deletion that did not happen", async function () {
  const server = makeServer();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const report = client.plugin.__test.deleteReport.bind(null);
  // Nothing was on disk: the host answered "missing", nothing was deleted.
  const missing = report({ done: 0, missing: 2, failures: [], workspaces: 0, workspaceFailures: [] });
  assert.ok(missing.indexOf("已彻底删除") < 0, "no deletion is claimed: " + missing);
  assert.ok(missing.indexOf("已无文件可删") >= 0, "the reason is named: " + missing);
  assert.ok(missing.indexOf("重启") < 0, "no restart hint for a deletion that did not happen: " + missing);
  // A workspace whose directory went but whose sessions partly failed is not a
  // deleted workspace.
  const partial = report({
    done: 1,
    missing: 0,
    failures: [],
    workspaces: 0,
    workspaceFailures: ["工作区「项目甲」的磁盘目录已删除，但有 1 个对话的会话文件未能删除。"]
  });
  assert.ok(partial.indexOf("已删除 1 个工作区") < 0, "a partial group is not a deleted workspace: " + partial);
  assert.ok(partial.indexOf("项目甲") >= 0, "the leftover group is named: " + partial);
});

test("a workspace delete that fails never records the 30-day acknowledgement", async function () {
  const server = makeServer();
  const storage = makeStorage();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace,
    storage: storage,
    server: function () {
      return { status: 500, body: { removed: false, error: "outside-root", detail: "not inside a root" } };
    }
  });
  const Overlay = componentFor(client, "shell.overlay", "session-trash-dialog");
  const renderer = render(Overlay, {});
  act(function () {
    client.plugin.__test.openWorkspaceDialog(WS_ONE);
  });
  typeInto(renderer, PHRASE);
  const confirmButtons = renderer.root.findAll(function (node) {
    return node.type === "button" && node.props.className === "st_btn st_btn_danger";
  });
  await act(async function () {
    confirmButtons[0].props.onClick();
    await new Promise(function (r) { setTimeout(r, 20); });
    for (let round = 0; round < 12; round += 1) await Promise.resolve();
  });
  assert.equal(storage.getItem("session-trash:delete-ack"), null, "a refused delete buys no memory");
  const text = textOf(renderer.root);
  assert.ok(
    text.indexOf("宿主拒绝删除该工作区目录") >= 0,
    "the failure is reported, not swallowed: " + text
  );
  assert.ok(text.indexOf("工作区登记已移除") < 0, "a failed delete never claims the registration went away: " + text);
  assert.ok(text.indexOf("已删除 1 个工作区") < 0, "a failed delete never claims a deleted workspace: " + text);
  assert.equal(client.plugin.__test.ackWithin30Days(), false);
});

test("workspace delete removes the directory before unregistering the workspace", async function () {
  // The host route only admits a workspace the live registry still names; the
  // user hit `workspace-unknown` because the old client unregistered first.
  const { renderer, server, client } = await openDialogCase(null, "workspace");
  typeInto(renderer, PHRASE);
  const confirmButtons = renderer.root.findAll(function (node) {
    return node.type === "button" && node.props.className === "st_btn st_btn_danger";
  });
  await act(async function () {
    confirmButtons[0].props.onClick();
    await new Promise(function (r) { setTimeout(r, 20); });
    for (let round = 0; round < 12; round += 1) await Promise.resolve();
  });
  const hits = client.fetched.filter(function (entry) {
    return entry.path === "/__session-trash/workspace-delete";
  });
  assert.equal(hits.length, 1);
  assert.equal(server.calls.workspaces.length, 1, "the registration is dropped exactly once");
  // Record the order in which the two halves happened.
  assert.ok(hits[0].at <= server.calls.workspaceAt[0], "the disk delete is issued before the unregister");
});

test("a re-rendered panel still acts on the selection it shows", async function () {
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [SESSION_A, SESSION_B, SESSION_C] });
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const Panel = componentFor(client, "main", undefined);
  const renderer = render(Panel, {});
  const boxes = renderer.root.findAll(function (node) {
    return node.type === "input" && node.props.type === "checkbox" && node.props.onChange !== undefined;
  });
  assert.ok(boxes.length >= 2, "two archived rows are listed");
  act(function () {
    boxes[0].props.onChange({ target: { checked: true } });
    boxes[1].props.onChange({ target: { checked: true } });
  });
  assert.ok(textOf(renderer.root).indexOf("本人已阅读并理解上述告知") < 0, "sanity: the panel, not a dialog");
  assert.ok(
    textOf(renderer.root).indexOf("\u5df2\u9009 2 \u4e2a") >= 0,
    "the toolbar shows two selected, got: " + textOf(renderer.root).replace(/\s+/g, " ").slice(0, 400)
  );
  // Simulate the slot owner rebuilding the entry's element tree between the
  // ticks and the act (new props identity, same slot, branch switches).
  act(function () {
    renderer.update(React.createElement(Panel, { rev: 1 }));
  });
  const deleteButton = buttonByText(renderer, "彻底删除选中");
  assert.ok(deleteButton, "the toolbar is still rendered");
  assert.equal(deleteButton.props.disabled, false, "the selection survives the re-mount");
  act(function () {
    deleteButton.props.onClick();
  });
  const view = client.plugin.__test.readSelection();
  assert.equal(view.length, 2, "the cards and the action share the module-scope selection: " + JSON.stringify(Array.from(view)));
  const dialogText = textOf(renderer.root);
  assert.ok(dialogText.indexOf("请先选中") < 0, "no 'nothing selected' after ticking two rows: " + dialogText);
});

test("archiveOne treats a rejected host call as a failure instead of a silent success", async function () {
  const server = makeServer();
  server.archiveOne = function () {
    return Promise.reject(new Error("session is active"));
  };
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  await assert.rejects(client.plugin.__test.archiveOne(SESSION_A, "甲-一"), /session is active/);
});

test("deleteReport always says something, even when nothing happened", async function () {
  const server = makeServer();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const report = client.plugin.__test.deleteReport({
    done: 0,
    missing: 0,
    failures: [],
    workspaces: 0,
    workspaceFailures: []
  });
  assert.ok(report.length > 0, "an empty report is what hid a click that did nothing");
  assert.ok(report.indexOf("没有删除任何东西") >= 0, report);
});

test("a partial session removal is reported as a failure, not as a deletion", async function () {
  const server = makeServer();
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace,
    server: function () {
      // The log directory went, the projection cache did not.
      return {
        status: 200,
        body: {
          removed: true,
          missing: false,
          complete: false,
          paths: ["C:\\dsh\\sessions\\--x--\\s1"],
          failures: [{ kind: "projection-cache", path: "C:\\dsh\\c1.json", error: "EPERM: operation not permitted" }]
        }
      };
    }
  });
  await assert.rejects(client.plugin.__test.hostDelete(SESSION_A), /EPERM/);
});

test("a workspace whose conversations cannot be archived is not deleted and says why", async function () {
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [] });
  server.archiveOne = function () {
    return Promise.reject(new Error("archive is unavailable"));
  };
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  await assert.rejects(client.plugin.__test.deleteWorkspace(WS_ONE), /未能移入回收站/);
  const diskCalls = client.fetched.filter(function (entry) {
    return entry.path === "/__session-trash/workspace-delete";
  });
  assert.equal(diskCalls.length, 0, "nothing on disk is touched when a conversation cannot be archived");
  assert.equal(server.calls.workspaces.length, 0, "the registration stays when nothing was deleted");
});

test("a failure is described once, not repeated by every layer that reports it", async function () {
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [] });
  server.archiveOne = function () {
    return Promise.reject(new Error("archive is unavailable"));
  };
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const error = await client.plugin.__test.deleteWorkspace(WS_ONE).then(
    function () {
      return null;
    },
    function (rejection) {
      return rejection;
    }
  );
  assert.ok(error !== null, "the call must reject");
  const text = String(error.message);
  const hits = text.split("未能移入回收站").length - 1;
  assert.equal(hits, 1, "the same failure sentence must not be printed twice: " + text);
});

test("a workspace without a registration API deletes nothing and names the reason", async function () {
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [] });
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: undefined
  });
  const result = await client.plugin.__test.deletePlanned(
    client.plugin.__test.planDelete([{ sessionId: "", workspaceId: WS_ONE }])
  );
  assert.equal(result.workspaces, 0);
  assert.equal(result.done, 0);
  assert.equal(result.workspaceFailures.length, 1);
  assert.ok(result.workspaceFailures[0].indexOf("没有可用来注销工作区") >= 0, result.workspaceFailures[0]);
  assert.equal(client.fetched.length, 0, "nothing may be sent when the registration cannot be released");
  assert.equal(server.calls.workspaces.length, 0);
});

test("the recycle bin groups a conversation opened in a workspace subdirectory", async function () {
  const server = makeServer();
  // Same workspace, one conversation opened one level deeper: it still belongs
  // to 项目甲 and must not appear under "unknown workspace".
  server.sessionList.set({
    byId: {
      [SESSION_A]: { id: SESSION_A, title: "甲-一", cwd: "D:\\Work\\alpha" },
      [SESSION_B]: { id: SESSION_B, title: "甲-二", cwd: "D:\\Work\\alpha\\src\\deep" }
    },
    items: [
      { id: SESSION_A, title: "甲-一", cwd: "D:\\Work\\alpha" },
      { id: SESSION_B, title: "甲-二", cwd: "D:\\Work\\alpha\\src\\deep" }
    ]
  });
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [SESSION_A, SESSION_B] });
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const view = client.plugin.__test.trashView(server.sessionList.getSnapshot(), server.workspaceList.getSnapshot());
  assert.equal(view.total, 2);
  const unknown = view.groups.filter(function (group) {
    return group.workspaceId === null;
  });
  assert.equal(unknown.length, 0, "no conversation of 项目甲 may land in the unknown group");
  const alpha = view.groups.filter(function (group) {
    return group.workspaceId === WS_ONE;
  })[0];
  assert.ok(alpha, "项目甲 group exists");
  assert.equal(alpha.rows.length, 2);
});

test("an archive failure explains itself instead of leading with the raw host error", async function () {
  const server = makeServer();
  server.workspaceList.set({ items: server.workspaces.slice(), archivedSessionIds: [] });
  server.archiveOne = function () {
    return Promise.reject(new Error("archive is unavailable"));
  };
  const client = await loadClient({
    sessionList: server.sessionList,
    workspaceList: server.workspaceList,
    archiveOne: server.archiveOne,
    unarchiveOne: server.unarchiveOne,
    deleteWorkspace: server.deleteWorkspace
  });
  const error = await client.plugin.__test.deleteWorkspace(WS_ONE).then(
    function () {
      return null;
    },
    function (rejection) {
      return rejection;
    }
  );
  const text = String(error.message);
  assert.ok(text.indexOf("未能移入回收站") >= 0, text);
  assert.equal(text.indexOf("archive is unavailable"), -1, "the raw host error must not be the leading explanation: " + text);
});