/**
 * Emit the Client half's bundled dictionaries as `locale/zh.json` and
 * `locale/en.json`, so the display metadata of the plugin (and the whole UI
 * string set) has exactly one source of truth: `lib/client.js`.
 *
 * The Client half is loaded the same way the Web client loads it, on a fake
 * `window.__ModuleLoader__`, and the dictionaries are captured through
 * `ctx.locale.register` during `apply(ctx)`.
 *
 * Usage: node scripts/dump-locale.js          (writes the two files)
 *        node scripts/dump-locale.js --check  (exit 1 when they are stale)
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const clientPath = join(root, "lib", "client.js");

/**
 * Load the Client half and return the dictionaries registered at apply time.
 * @returns `{ zh, en }`.
 */
async function loadDictionaries() {
  const source = await readFile(clientPath, "utf8");
  const registered = { zh: null, en: null, plugin: null };
  const sandbox = {
    window: {},
    document: undefined,
    navigator: undefined,
    localStorage: undefined,
    console: console,
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    fetch: undefined
  };
  sandbox.window.__ModuleLoader__ = {
    load: function (spec) {
      const result = spec.factory(function (specifier) {
        if (specifier === "react") return { createElement: function () {}, useState: function (v) { return [typeof v === "function" ? v() : v, function () {}]; }, useEffect: function () {}, useRef: function () { return {}; }, useMemo: function (f) { return f(); } };
        throw new Error("unexpected require: " + specifier);
      });
      registered.plugin = result;
    }
  };
  vm.runInNewContext(source, sandbox, { filename: "lib/client.js" });
  const plugin = registered.plugin;
  const ctx = {
    sessions: {}, uiWorkspace: {}, workspaces: {}, layout: {},
    slots: { inject: function () {}, register: function () { return function () {}; } },
    locale: {
      bind: function () { return function (key) { return key; }; },
      subscribe: function () { return function () {}; },
      register: function (ns, dictionaries) {
        registered.ns = ns;
        registered.zh = dictionaries.zh;
        registered.en = dictionaries.en;
        return function () {};
      }
    },
    effect: function (factory) {
      factory();
      return function () {};
    }
  };
  plugin.apply(ctx);
  if (!registered.zh || !registered.en) throw new Error("dictionaries were not registered");
  return { ns: registered.ns, zh: registered.zh, en: registered.en };
}

/**
 * Collect every dictionary key the Client half actually asks for.
 *
 * `t("x")` and `format("x", …)` are the only lookup paths (t falls back to the
 * key name itself), so a key used at a call site but missing from the bundled
 * dictionary would reach the user as the literal `x`. Comparing the JSON files
 * against the dictionaries cannot catch that, because the key is absent from
 * both sides. This is the check that does.
 *
 * The bare identifier forms (`t(key)`, `format(key, …)`) are reported by name so
 * a genuinely dynamic lookup is visible rather than silently skipped.
 * @param source - Client half source text.
 * @returns `{ literalKeys, dynamicKeys }`.
 */
function callSiteKeys(source) {
  const literalKeys = new Set();
  const dynamicKeys = new Set();
  const pattern = /\b(t|format)\(\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[A-Za-z_$][\w$]*)/g;
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const argument = match[2];
    const quoted = argument[0] === '"' || argument[0] === "'";
    if (quoted) {
      literalKeys.add(argument.slice(1, -1));
      continue;
    }
    // `t(` / `format(` also appear as the function's own declarations; those
    // are filtered by the caller (they have no `(` before the identifier).
    if (argument === "key" || argument === "label" || argument === "value") continue;
    dynamicKeys.add(match[1] + "(" + argument + ")");
  }
  return { literalKeys: literalKeys, dynamicKeys: dynamicKeys };
}

/**
 * Fail when a key used by the Client half is defined in neither dictionary, or
 * when the two dictionaries disagree on their key set.
 * @param source - Client half source text.
 * @param zh - Chinese dictionary.
 * @param en - English dictionary.
 */
function assertKeysDefined(source, zh, en) {
  const problems = [];
  const zhKeys = Object.keys(zh);
  const enKeys = Object.keys(en);
  for (const key of zhKeys) {
    if (!Object.prototype.hasOwnProperty.call(en, key)) problems.push("missing in en: " + key);
  }
  for (const key of enKeys) {
    if (!Object.prototype.hasOwnProperty.call(zh, key)) problems.push("missing in zh: " + key);
  }
  const { literalKeys, dynamicKeys } = callSiteKeys(source);
  for (const key of literalKeys) {
    if (!Object.prototype.hasOwnProperty.call(zh, key)) problems.push("used but not defined: " + key);
  }
  if (problems.length > 0) {
    throw new Error("dictionary keys disagree with the call sites:\n  " + problems.join("\n  "));
  }
  return { used: literalKeys.size, dynamic: Array.from(dynamicKeys) };
}

/**
 * Keys that are defined but never used. Reported, not fatal: the module's own
 * `meta.title` / `meta.description` are read through the locale files.
 * @param source - Client half source text.
 * @param zh - Chinese dictionary.
 * @returns Sorted key names.
 */
function unusedKeys(source, zh) {
  const { literalKeys } = callSiteKeys(source);
  return Object.keys(zh)
    .filter(function (key) {
      return !literalKeys.has(key) && !key.startsWith("meta.");
    })
    .sort();
}

/**
 * Build the locale file body for one language.
 * @param dictionaries - All strings of that language.
 * @returns Pretty-printed JSON with a trailing newline.
 */
function localeBody(dictionaries) {
  return JSON.stringify({ meta: { title: dictionaries["panel.title"], description: dictionaries["panel.description"] } }, null, 2) + "\n";
}

const dictionaries = await loadDictionaries();
if (typeof dictionaries.zh["panel.description"] !== "string" || typeof dictionaries.en["panel.description"] !== "string") {
  throw new Error("panel.description must exist in both dictionaries");
}
const source = await readFile(clientPath, "utf8");
const keyStats = assertKeysDefined(source, dictionaries.zh, dictionaries.en);
console.log("call-site keys: " + keyStats.used + " defined, " + keyStats.dynamic.length + " dynamic");
for (const dynamic of keyStats.dynamic) console.log("  dynamic key: " + dynamic);
const unused = unusedKeys(source, dictionaries.zh);
if (unused.length > 0) console.log("unused keys: " + unused.join(", "));
const targets = [
  { path: join(root, "locale", "zh.json"), body: localeBody(dictionaries.zh) },
  { path: join(root, "locale", "en.json"), body: localeBody(dictionaries.en) }
];
const check = process.argv.includes("--check");
let stale = false;
for (const target of targets) {
  let current = "";
  try {
    current = await readFile(target.path, "utf8");
  } catch (error) {
    current = "";
  }
  if (current === target.body) {
    console.log("up to date: " + target.path);
    continue;
  }
  stale = true;
  if (check) {
    console.log("stale: " + target.path);
    continue;
  }
  await writeFile(target.path, target.body, "utf8");
  console.log("written: " + target.path);
}
if (check && stale) process.exitCode = 1;
