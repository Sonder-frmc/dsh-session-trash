window.__ModuleLoader__.load({
  id: "@local/session-trash",
  factory(require) {
    const React = require("react");
    const h = React.createElement;

    let ReactDOM = null;
    try {
      ReactDOM = require("react-dom");
    } catch (error) {
      ReactDOM = null;
    }

    const NS = "@local/session-trash";
    const STYLE_ID = "session-trash-style";
    const REMOVED_KEY = "session-trash:removed";
    const ARCHIVED_AT_KEY = "session-trash:archived-at";
    const ACK_KEY = "session-trash:delete-ack";
    const HOST_GLOBAL = "__DSH_SESSION_TRASH__";
    const TOKEN_HEADER = "x-session-trash-token";
    const ACK_DAYS = 30;
    const ACK_TTL_MS = ACK_DAYS * 24 * 60 * 60 * 1000;
    const TITLE_LIMIT = 10;

    const zh = {
      "panel.title": "回收站",
      "panel.description": "把会话移入回收站、恢复会话；彻底删除会话日志与投影缓存，或连同磁盘目录一起删除工作区。",
      "panel.empty": "回收站是空的",
      "panel.hint": "彻底删除只移除该对话的会话日志与投影缓存。",
      "panel.count": "{n} 个对话",
      "panel.selectAll": "全选",
      "panel.clearSelection": "取消全选",
      "panel.restoreSelected": "恢复选中",
      "panel.deleteSelected": "彻底删除选中",
      "panel.selected": "已选 {n} 个",
      "panel.groupUnknown": "未分组",
      "panel.archivedAt": "移入时间",
      "panel.running": "运行中",
      "panel.noTitle": "未命名对话",
      "panel.badge": "回收站（{n}）",
      "menu.open": "打开回收站",
      "menu.restoreAll": "恢复全部",
      "menu.emptyAll": "清空回收站",
      "row.restore": "恢复",
      "row.delete": "彻底删除",
      "group.restore": "恢复该组",
      "group.delete": "彻底删除该组",
      "action.archive": "移入回收站",
      "ws.title": "删除工作区",
      "ws.warn": "⚠⚠ 此操作无法恢复，且会删除磁盘文件",
      "ws.name": "工作区：{name}",
      "ws.path": "磁盘路径：{path}",
      "ws.count": "该工作区共有 {n} 个对话，其会话日志与投影缓存一并删除。",
      "ws.pathUnsafe": "该目录不在允许删除的根目录下，删除会被宿主拒绝。",
      "ws.confirm": "删除工作区",
      "delete.title": "彻底删除对话",
      "delete.warn": "⚠ 此操作无法恢复",
      "delete.scope": "删除范围：会话日志 + 投影缓存",
      "delete.wsScope": "删除范围：该工作区的全部磁盘文件 + 该工作区的全部对话",
      "delete.scopeMixed": "删除范围：下方每段标注的各自范围",
      "delete.count": "共 {n} 个对话。",
      "delete.restartHint": "彻底删除成功后，需要重启一次 DSH 才会完全生效（会话列表与侧栏计数由宿主缓存）。",
      "delete.listMore": "…（还有 {n} 个）",
      "delete.ackHint": "本人已阅读并理解上述告知",
      "delete.ackNote": "（有效期一个月）",
      "delete.ackInput": "请在此输入上方告知全文",
      "delete.ackRemembered": "一个月内已确认过，可直接删除。",
      "delete.ackAgain": "重新输入确认",
      "delete.confirm": "彻底删除",
      "action.cancel": "取消",
      "busy": "处理中…",
      "host.unavailable": "宿主部分不可用，文件未删除。",
      "host.denied": "宿主拒绝删除（会话不在归档集合中）。",
      "host.refused": "宿主拒绝删除该工作区目录：{reason}",
      "host.refusedSession": "宿主拒绝删除这个会话：{reason}",
      "error.prefix": "操作失败：",
      "error.generic": "发生了未知错误。",
      "error.nothingSelected": "请先选中要操作的对话。",
      "error.archiveActive": "「{title}」正在运行，已中断其运行并移入回收站。",
      "delete.done": "已彻底删除 {ok} 个对话。",
      "delete.partial": "已彻底删除 {ok} 个，失败 {bad} 个：{reasons}",
      "delete.allFailed": "删除失败：{reasons}",
      "delete.wsDone": "已删除 {n} 个工作区（磁盘目录）。",
      "delete.wsFailed": "{n} 个工作区未能完整删除：{reasons}",
      "delete.nothingOnDisk": "{n} 个对话在磁盘上已无文件可删（未做任何删除，也未从列表隐藏）。",
      "delete.wsSelectionNote": "本对话框里的「工作区」段只会在你选中工作区行本身时出现；在回收站里勾选对话只删除这些对话的会话日志与投影缓存，不会删除工作区目录。",
      "ws.sessionsFailed": "工作区「{name}」的磁盘目录已删除，但有 {n} 个对话的会话文件未能删除。",
      "ws.archiveFailed": "工作区「{name}」有 {n} 个对话未能移入回收站，故该工作区未删除（目录与对话都未动）。",
      "ws.noService": "无法删除工作区「{name}」：当前没有可用来注销工作区的宿主接口，故未做任何删除。",
      "delete.nothingDone": "没有删除任何东西：宿主没有确认删除任何文件，请重试或查看宿主日志。",
      "action.done": "完成",
      "archive.title": "移入回收站",
      "archive.body": "把「{title}」移入回收站？之后可以随时恢复。",
      "archive.confirm": "移入回收站",
    };
    const en = {
      "panel.title": "Recycle bin",
      "panel.description": "Move sessions to the recycle bin, restore them, delete session logs and projection caches permanently, or delete a workspace together with its disk directory.",
      "panel.empty": "The recycle bin is empty",
      "panel.hint": "Permanent delete only removes this session's logs and projection cache.",
      "panel.count": "{n} sessions",
      "panel.selectAll": "Select all",
      "panel.clearSelection": "Clear selection",
      "panel.restoreSelected": "Restore selected",
      "panel.deleteSelected": "Delete selected",
      "panel.selected": "{n} selected",
      "panel.groupUnknown": "Ungrouped",
      "panel.archivedAt": "Archived",
      "panel.running": "Running",
      "panel.noTitle": "Untitled session",
      "panel.badge": "Recycle bin ({n})",
      "menu.open": "Open recycle bin",
      "menu.restoreAll": "Restore all",
      "menu.emptyAll": "Empty recycle bin",
      "row.restore": "Restore",
      "row.delete": "Delete permanently",
      "group.restore": "Restore this group",
      "group.delete": "Delete this group permanently",
      "action.archive": "Move to recycle bin",
      "ws.title": "Delete workspace",
      "ws.warn": "⚠⚠ This cannot be undone, and it deletes files on disk",
      "ws.name": "Workspace: {name}",
      "ws.path": "Disk path: {path}",
      "ws.count": "All {n} sessions in this workspace lose their logs and projection cache as well.",
      "ws.pathUnsafe": "This directory is not below an allowed root; the host will refuse to delete it.",
      "ws.confirm": "Delete workspace",
      "delete.title": "Delete session permanently",
      "delete.warn": "⚠ This cannot be undone",
      "delete.scope": "Scope: session logs + projection cache",
      "delete.wsScope": "Scope: every file of that workspace on disk + every session of that workspace",
      "delete.scopeMixed": "Scope: as marked on each section below",
      "delete.count": "{n} sessions in total.",
      "delete.restartHint": "After a permanent delete, restart DSH once for it to take full effect (the host caches session lists and counters).",
      "delete.listMore": "… ({n} more)",
      "delete.ackHint": "本人已阅读并理解上述告知",
      "delete.ackNote": "(valid for one month)",
      "delete.ackInput": "Type the statement above here",
      "delete.ackRemembered": "Confirmed within the last month; you can delete directly.",
      "delete.ackAgain": "Type the confirmation again",
      "delete.confirm": "Delete permanently",
      "action.cancel": "Cancel",
      "busy": "Working…",
      "host.unavailable": "The host side is unavailable; nothing was deleted.",
      "host.denied": "The host refused the delete (the session is not archived).",
      "host.refused": "The host refused to delete that workspace directory: {reason}",
      "host.refusedSession": "The host refused to delete this session: {reason}",
      "error.prefix": "Action failed: ",
      "error.generic": "Unknown error.",
      "error.nothingSelected": "Select at least one session first.",
      "error.archiveActive": "\"{title}\" was running; it was stopped and moved to the recycle bin.",
      "delete.done": "Deleted {ok} sessions permanently.",
      "delete.partial": "Deleted {ok}, failed {bad}: {reasons}",
      "delete.allFailed": "Delete failed: {reasons}",
      "delete.wsDone": "Deleted {n} workspaces (disk directories).",
      "delete.wsFailed": "{n} workspaces were not fully deleted: {reasons}",
      "delete.nothingOnDisk": "{n} sessions had no files left on disk (nothing was deleted and they stay listed).",
      "delete.wsSelectionNote": "The workspace section below only appears when you selected the workspace row itself; ticking sessions in the recycle bin deletes only their logs and projection caches, never the workspace directory.",
      "ws.sessionsFailed": "Workspace \"{name}\": the disk directory is gone, but {n} of its sessions were not deleted.",
      "ws.archiveFailed": "Workspace \"{name}\": {n} of its sessions could not be moved into the recycle bin, so it was not deleted (neither its directory nor its conversations were touched).",
    "ws.noService": "Cannot delete workspace \"{name}\": the host exposes no registration API here, so nothing was deleted.",
      "delete.nothingDone": "Nothing was deleted: the host did not confirm removing a single file. Please retry, or check the host log.",
      "action.done": "Done",
      "archive.title": "Move to recycle bin",
      "archive.body": "Move \"{title}\" to the recycle bin? You can restore it at any time.",
      "archive.confirm": "Move to recycle bin",
    };

    const styleText = [
      ".st_icon{display:inline-flex;align-items:center;justify-content:center;position:relative;width:100%;height:100%;color:inherit;}",
      ".st_iconGlyph{display:block;width:18px;height:18px;}",
      ".st_panel{display:flex;flex-direction:column;gap:10px;height:100%;box-sizing:border-box;padding:16px 18px;overflow:hidden;color:var(--dsw-alias-text,inherit);}",
      ".st_header{display:flex;align-items:center;gap:10px;flex:none;}",
      ".st_title{font-size:15px;font-weight:600;}",
      ".st_count{font-size:11px;opacity:.75;color:var(--dsw-alias-text-secondary,inherit);}",
      ".st_toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;flex:none;}",
      ".st_spacer{flex:1;}",
      ".st_btn{font:inherit;font-size:12px;padding:3px 10px;border-radius:var(--dsw-radius-s,6px);border:1px solid var(--dsw-alias-border,currentColor);background:transparent;color:inherit;cursor:pointer;}",
      ".st_btn:hover:not(:disabled){background:var(--dsw-alias-bg-hover,transparent);}",
      ".st_btn:disabled{opacity:.45;cursor:default;}",
      ".st_btn_danger{border-color:var(--dsw-alias-danger,currentColor);color:var(--dsw-alias-danger,inherit);}",
      ".st_body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:8px;}",
      ".st_group{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border,rgba(128,128,128,.28));border-radius:var(--dsw-radius-m,8px);}",
      ".st_groupHead{display:flex;align-items:center;gap:8px;padding:6px 10px;background:var(--dsw-alias-bg-subtle,transparent);border-radius:var(--dsw-radius-m,8px) var(--dsw-radius-m,8px) 0 0;font-size:12px;}",
      ".st_groupTitle{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;}",
      ".st_groupPath{font-size:10px;opacity:.65;color:var(--dsw-alias-text-secondary,inherit);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
      ".st_row{display:flex;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid var(--dsw-alias-border,rgba(128,128,128,.18));cursor:default;}",
      ".st_row:hover{background:var(--dsw-alias-bg-hover,transparent);}",
      ".st_check{flex:none;}",
      ".st_rowText{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px;}",
      ".st_name{font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
      ".st_meta{display:flex;align-items:center;gap:8px;font-size:10px;opacity:.75;color:var(--dsw-alias-text-secondary,inherit);}",
      ".st_chip{padding:0 5px;border-radius:999px;border:1px solid var(--dsw-alias-border,currentColor);font-size:9px;}",
      ".st_chip_on{border-color:var(--dsw-alias-success,currentColor);color:var(--dsw-alias-success,inherit);}",
      ".st_empty{padding:28px 6px;text-align:center;font-size:13px;opacity:.75;color:var(--dsw-alias-text-secondary,inherit);}",
      ".st_status{flex:none;font-size:12px;color:var(--dsw-alias-danger,inherit);}",
      ".st_menu{position:fixed;z-index:2147483000;min-width:210px;max-width:320px;padding:4px;display:flex;flex-direction:column;gap:2px;box-sizing:border-box;background:var(--dsw-alias-bg-elevated,rgba(24,24,24,.98));border:1px solid var(--dsw-alias-border,rgba(128,128,128,.35));border-radius:var(--dsw-radius-m,8px);box-shadow:0 8px 24px rgba(0,0,0,.28);color:var(--dsw-alias-text,inherit);font-size:12px;}",
      ".st_menuItem{font:inherit;font-size:12px;text-align:left;padding:5px 9px;border:0;border-radius:var(--dsw-radius-s,6px);background:transparent;color:inherit;cursor:pointer;}",
      ".st_menuItem:hover:not(:disabled){background:var(--dsw-alias-bg-hover,rgba(128,128,128,.14));}",
      ".st_menuItem:disabled{opacity:.45;cursor:default;}",
      ".st_menuItem_danger{color:var(--dsw-alias-danger,inherit);}",
      ".st_menuSep{height:1px;margin:3px 2px;background:var(--dsw-alias-border,rgba(128,128,128,.25));}",
      ".st_backdrop{position:fixed;inset:0;z-index:2147482990;background:rgba(0,0,0,.35);}",
      ".st_dialog{position:fixed;z-index:2147483001;left:50%;top:50%;transform:translate(-50%,-50%);width:min(500px,calc(100vw - 48px));max-height:calc(100vh - 80px);overflow:auto;box-sizing:border-box;padding:16px 18px;display:flex;flex-direction:column;gap:10px;background:var(--dsw-alias-bg-elevated,rgba(24,24,24,.98));border:1px solid var(--dsw-alias-border,rgba(128,128,128,.35));border-radius:var(--dsw-radius-m,8px);box-shadow:0 12px 40px rgba(0,0,0,.35);color:var(--dsw-alias-text,inherit);font-size:13px;}",
      ".st_dialogTitle{font-size:14px;font-weight:600;}",
      ".st_dialogBody{font-size:12px;line-height:1.6;opacity:.9;white-space:pre-wrap;}",
      ".st_dialogWarn{font-size:12px;line-height:1.6;padding:6px 8px;border-radius:var(--dsw-radius-s,6px);border:1px solid var(--dsw-alias-danger,currentColor);color:var(--dsw-alias-danger,inherit);font-weight:600;}",
      ".st_list{margin:0;padding-left:18px;font-size:12px;line-height:1.5;}",
      ".st_list li{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}",
      ".st_more{font-size:11px;opacity:.75;color:var(--dsw-alias-text-secondary,inherit);}",
      ".st_section{border:1px solid var(--dsw-alias-border,rgba(128,128,128,.28));border-radius:var(--dsw-radius-s,6px);padding:8px 10px;display:flex;flex-direction:column;gap:6px;}",
      ".st_sectionTitle{font-size:12px;font-weight:600;}",
      ".st_ack{display:flex;flex-direction:column;gap:6px;}",
      ".st_ackRow{display:flex;align-items:center;gap:8px;}",
      ".st_ackText{flex:1;min-width:0;padding:6px 9px;border-radius:var(--dsw-radius-s,6px);border:1px dashed var(--dsw-alias-accent,currentColor);background:var(--dsw-alias-bg-subtle,transparent);color:var(--dsw-alias-accent,currentColor);font-size:12px;line-height:1.5;user-select:text;-webkit-user-select:text;cursor:text;}",
      ".st_ackNote{flex:none;font-size:11px;color:var(--dsw-alias-text-secondary,inherit);}",
      ".st_input{font:inherit;font-size:12px;padding:5px 8px;border-radius:var(--dsw-radius-s,6px);border:1px solid var(--dsw-alias-border,currentColor);background:var(--dsw-alias-bg-subtle,transparent);color:inherit;width:100%;box-sizing:border-box;}",
      ".st_dialogActions{display:flex;justify-content:flex-end;gap:8px;}",
      ".st_dialogError{font-size:11px;color:var(--dsw-alias-danger,inherit);}",
      ".st_note{font-size:11px;color:var(--dsw-alias-text-secondary,inherit);}"
    ].join("\n");

    let api = null;
    let restoreFocus = null;

    // ---------------------------------------------------------------------
    // Localization and small helpers
    // ---------------------------------------------------------------------

    function t(key) {
      if (api && typeof api.t === "function") {
        try {
          const value = api.t(key);
          if (typeof value === "string" && value.length > 0) return value;
        } catch (error) {
          // Fall through to the bundled dictionary.
        }
      }
      return typeof zh[key] === "string" ? zh[key] : key;
    }

    function format(key, vars) {
      const template = t(key);
      if (vars === undefined || vars === null) return template;
      return template.replace(/\{([a-zA-Z]+)\}/g, function (match, name) {
        return vars[name] === undefined ? match : String(vars[name]);
      });
    }

    function isElement(value) {
      return !!value && typeof value === "object" && value.nodeType === 1 && typeof value.closest === "function";
    }

    function errorText(error) {
      if (error && typeof error.message === "string" && error.message.length > 0) return error.message;
      return t("error.generic");
    }

    function readMap(key) {
      try {
        const raw = window.localStorage.getItem(key);
        if (typeof raw !== "string" || raw === "") return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (error) {
        return {};
      }
    }

    function writeMap(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        // Storage may be unavailable; the trash still works without timestamps.
      }
    }

    function removedSet() {
      return readMap(REMOVED_KEY);
    }

    function archivedAtOf(sessionId) {
      const value = readMap(ARCHIVED_AT_KEY)[sessionId];
      return typeof value === "string" ? value : "";
    }

    function recordArchived(ids) {
      const map = readMap(ARCHIVED_AT_KEY);
      const now = new Date().toISOString();
      ids.forEach(function (id) {
        map[id] = now;
      });
      writeMap(ARCHIVED_AT_KEY, map);
    }

    function markRemoved(id) {
      const map = readMap(REMOVED_KEY);
      map[id] = new Date().toISOString();
      writeMap(REMOVED_KEY, map);
    }

    function formatTime(value) {
      if (typeof value !== "string" || value === "") return "—";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "—";
      const pad = function (part) {
        return String(part).padStart(2, "0");
      };
      return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
    }

    function samePath(left, right) {
      if (typeof left !== "string" || typeof right !== "string") return false;
      const trim = function (value) {
        return value.replace(/[\\/]+$/, "").replace(/\\/g, "/");
      };
      return trim(left).toLowerCase() === trim(right).toLowerCase();
    }

    /**
     * Whether `candidate` is `parent` or lives below it. A conversation opened
     * in a subdirectory of a workspace still belongs to that workspace: grouping
     * by exact path equality put it under "unknown workspace" in the recycle bin
     * while the delete dialog counted it under its workspace.
     */
    function pathWithin(candidate, parent) {
      if (typeof candidate !== "string" || typeof parent !== "string") return false;
      const normalize = function (value) {
        return value.replace(/[\\/]+$/, "").replace(/\\/g, "/").toLowerCase();
      };
      const inner = normalize(candidate);
      const outer = normalize(parent);
      if (inner === "" || outer === "") return false;
      return inner === outer || inner.indexOf(outer + "/") === 0;
    }

    function titleOf(row) {
      if (!row) return t("panel.noTitle");
      const title = row.displayTitle || row.title;
      return typeof title === "string" && title.trim() !== "" ? title : t("panel.noTitle");
    }

    function ackPhrase() {
      return t("delete.ackHint");
    }

    /**
     * Compare typed text with the acknowledgement phrase. Full-width brackets,
     * spaces and full-width spaces are differences in rendering only, never in
     * meaning, so the comparison ignores them together with letter case.
     */
    function normalizePhrase(value) {
      return String(value === undefined || value === null ? "" : value)
        .replace(/[\s\u3000]+/g, "")
        .replace(/[（]/g, "(")
        .replace(/[）]/g, ")")
        .toLowerCase();
    }

    function matchPhrase(value) {
      const expected = normalizePhrase(ackPhrase());
      return expected !== "" && normalizePhrase(value) === expected;
    }

    function readAckStamp() {
      let stored = "";
      try {
        stored = window.localStorage.getItem(ACK_KEY);
      } catch (error) {
        stored = "";
      }
      if (typeof stored !== "string" || stored === "") return "";
      const parsed = Number.parseInt(stored, 10);
      if (!Number.isFinite(parsed) || parsed <= 0) return "";
      return stored;
    }

    /**
     * The stored acknowledgement timestamp while it is still inside the
     * validity window; an empty string otherwise (including clock skew and
     * unreadable storage).
     */
    function getAckKey(now) {
      const stored = readAckStamp();
      if (stored === "") return "";
      const elapsed = (typeof now === "number" ? now : Date.now()) - Number.parseInt(stored, 10);
      if (elapsed < 0 || elapsed > ACK_TTL_MS) return "";
      return stored;
    }

    function ackWithin30Days(now) {
      return getAckKey(now) !== "";
    }

    function grantAck() {
      const now = String(Date.now());
      try {
        window.localStorage.setItem(ACK_KEY, now);
      } catch (error) {
        // Without storage the user types the phrase again; nothing else breaks.
      }
      return now;
    }

    function revokeAck() {
      try {
        window.localStorage.removeItem(ACK_KEY);
      } catch (error) {
        // Best effort.
      }
    }

    function ackDaysLeft(now) {
      const current = typeof now === "number" ? now : Date.now();
      const key = getAckKey(current);
      if (key === "") return 0;
      const remaining = ACK_TTL_MS - (current - Number.parseInt(key, 10));
      return Math.max(0, Math.ceil(remaining / (24 * 60 * 60 * 1000)));
    }

    // Stores: sessions list, workspace list, and the trash view model
    // ---------------------------------------------------------------------

    function sessionsSnapshot() {
      if (!api || !api.sessions || !api.sessions.list) return null;
      try {
        return api.sessions.list.getSnapshot();
      } catch (error) {
        return null;
      }
    }

    function workspacesSnapshot() {
      if (!api || !api.workspaces || !api.workspaces.list) return null;
      try {
        return api.workspaces.list.getSnapshot();
      } catch (error) {
        return null;
      }
    }

    /**
     * Subscribe to a service list and return the unsubscribe function. The list
     * is resolved on every attempt, so a list that is replaced or only becomes
     * available after mount is still followed.
     */
    function subscribeList(getList, onChange) {
      let off = null;
      try {
        const list = getList();
        if (list && typeof list.subscribe === "function") off = list.subscribe(onChange);
      } catch (error) {
        off = null;
      }
      return function () {
        if (typeof off === "function") {
          try {
            off();
          } catch (error) {
            // A failing unsubscribe must not break the component.
          }
        }
      };
    }

    function useListValue(getSnapshot, getList) {
      return function useListValueHook() {
        const [value, setValue] = React.useState(function () {
          return getSnapshot();
        });
        React.useEffect(function () {
          let alive = true;
          let retry = null;
          const sync = function () {
            if (!alive) return;
            const next = getSnapshot();
            setValue(function (previous) {
              return previous === next ? previous : next;
            });
          };
          const stop = subscribeList(getList, sync);
          sync();
          // A list that arrives after mount is picked up by a short retry; the
          // retry stops as soon as the snapshot exists.
          let attempts = 0;
          const attempt = function () {
            if (!alive) return;
            attempts += 1;
            sync();
            if (getSnapshot() === null && attempts < 20) retry = window.setTimeout(attempt, 250);
          };
          if (getSnapshot() === null) retry = window.setTimeout(attempt, 250);
          return function () {
            alive = false;
            if (retry !== null) window.clearTimeout(retry);
            stop();
          };
        }, []);
        return value;
      };
    }

    const useSessionStore = useListValue(sessionsSnapshot, function () {
      return api && api.sessions ? api.sessions.list : null;
    });
    const useWorkspaceStore = useListValue(workspacesSnapshot, function () {
      return api && api.workspaces ? api.workspaces.list : null;
    });

    function useLocaleVersion() {
      const [version, setVersion] = React.useState(0);
      React.useEffect(function () {
        if (!api || !api.locale || typeof api.locale.subscribe !== "function") return undefined;
        let off = null;
        try {
          off = api.locale.subscribe(function () {
            setVersion(function (current) {
              return current + 1;
            });
          });
        } catch (error) {
          off = null;
        }
        return function () {
          if (typeof off === "function") {
            try {
              off();
            } catch (error) {
              // Ignore.
            }
          }
        };
      }, []);
      return version;
    }

    /**
     * Build the grouped recycle-bin view from both list snapshots. The archive
     * membership comes from the host workspace list; labels/cwd come from the
     * session list, and local tombstones hide sessions the host just deleted.
     */
    function trashView(sessionSnapshot, workspaceSnapshot) {
      const archived = workspaceSnapshot && Array.isArray(workspaceSnapshot.archivedSessionIds) ? workspaceSnapshot.archivedSessionIds : [];
      const removed = removedSet();
      const sessionById = (sessionSnapshot && sessionSnapshot.byId) || {};
      const workspaces = (workspaceSnapshot && Array.isArray(workspaceSnapshot.items) ? workspaceSnapshot.items : []).filter(function (item) {
        return item && typeof item.workspaceId === "string";
      });
      const groups = [];
      const byKey = {};
      let total = 0;
      archived.forEach(function (sessionId) {
        if (typeof sessionId !== "string" || removed[sessionId]) return;
        const session = sessionById[sessionId] || null;
        const cwd = session && typeof session.cwd === "string" ? session.cwd : "";
        let workspace = null;
        for (let index = 0; index < workspaces.length; index += 1) {
          const candidate = workspaces[index];
          if (!pathWithin(cwd, candidate.path)) continue;
          // The deepest containing workspace wins: nested workspaces must not
          // make a conversation appear under the outer one.
          if (workspace === null || candidate.path.length > workspace.path.length) workspace = candidate;
        }
        const key = workspace ? workspace.workspaceId : "__none__";
        if (!byKey[key]) {
          byKey[key] = {
            key: key,
            workspaceId: workspace ? workspace.workspaceId : null,
            title: workspace ? workspace.title || workspace.path || workspace.workspaceId : t("panel.groupUnknown"),
            path: workspace ? workspace.path || "" : "",
            rows: []
          };
          groups.push(byKey[key]);
        }
        byKey[key].rows.push({
          id: sessionId,
          title: titleOf(session),
          running: !!(session && session.running),
          cwd: cwd,
          archivedAt: archivedAtOf(sessionId)
        });
        total += 1;
      });
      groups.forEach(function (group) {
        group.rows.sort(function (left, right) {
          const leftTime = left.archivedAt === "" ? 0 : Date.parse(left.archivedAt);
          const rightTime = right.archivedAt === "" ? 0 : Date.parse(right.archivedAt);
          if (leftTime !== rightTime) return rightTime - leftTime;
          return left.title.localeCompare(right.title);
        });
      });
      const ordered = [];
      groups.forEach(function (group) {
        if (group.workspaceId !== null) ordered.push(group);
      });
      groups.forEach(function (group) {
        if (group.workspaceId === null) ordered.push(group);
      });
      ordered.sort(function (left, right) {
        if (left.workspaceId === null && right.workspaceId !== null) return 1;
        if (left.workspaceId !== null && right.workspaceId === null) return -1;
        return left.title.localeCompare(right.title);
      });
      return { groups: ordered, total: total };
    }

    /**
     * The sessions that belong to a workspace.
     *
     * The registry is authoritative: `workspace.sessionIds` is the host's own
     * membership list, so it is unioned with the rows whose `cwd` matches the
     * workspace path. Matching on the path alone under-counted whenever the
     * registry knew about a session the client-side `cwd` no longer reflected,
     * and that under-count was printed to the user as "N sessions".
     */
    function sessionsOfWorkspace(workspace, includeArchived, includeChildren) {
      const snapshot = sessionsSnapshot();
      const byId = (snapshot && snapshot.byId) || {};
      const workspaceSnapshot = workspacesSnapshot();
      const archived = (workspaceSnapshot && workspaceSnapshot.archivedSessionIds) || [];
      const declared = workspace && Array.isArray(workspace.sessionIds) ? workspace.sessionIds : [];
      const rows = [];
      const seen = {};
      function admit(id, row) {
        if (!row) return;
        // Child (subagent) sessions own log directories of their own. They are
        // out of scope for the recycle-bin panel, but a whole-workspace delete
        // must take them with it: leaving them behind would keep files of a
        // workspace whose directory is gone.
        if (row.parentId && !includeChildren) return;
        if (seen[id]) return;
        if (!includeArchived && archived.indexOf(id) >= 0) return;
        seen[id] = true;
        rows.push(row);
      }
      declared.forEach(function (id) {
        if (typeof id === "string" && id !== "") admit(id, byId[id]);
      });
      Object.keys(byId).forEach(function (id) {
        const row = byId[id];
        if (!row) return;
        if (typeof row.cwd !== "string" || !samePath(row.cwd, workspace && workspace.path)) return;
        admit(id, row);
      });
      return rows;
    }

    // ---------------------------------------------------------------------
    // UI state: menu, dialog, operation progress and status (module store)
    // ---------------------------------------------------------------------

    let viewState = { menu: null, dialog: null, op: null, status: "" };
    const viewListeners = new Set();

    function emitView() {
      viewListeners.forEach(function (listener) {
        try {
          listener();
        } catch (error) {
          // One broken listener must never break the others.
        }
      });
    }

    function patchView(patch) {
      viewState = Object.assign({}, viewState, patch);
      emitView();
    }

    function useViewState() {
      const [state, setState] = React.useState(viewState);
      React.useEffect(function () {
        const listener = function () {
          setState(viewState);
        };
        viewListeners.add(listener);
        listener();
        return function () {
          viewListeners.delete(listener);
        };
      }, []);
      return state;
    }

    function busyNow() {
      return !!(viewState.op && viewState.op.busy);
    }

    function closeMenu() {
      if (viewState.menu === null) return;
      patchView({ menu: null });
    }

    function openMenu(event, items) {
      if (!event) return;
      const width = typeof window !== "undefined" && window.innerWidth ? window.innerWidth : 1440;
      const height = typeof window !== "undefined" && window.innerHeight ? window.innerHeight : 900;
      patchView({
        menu: {
          x: Math.max(8, Math.min(Math.round(event.clientX || 0), width - 240)),
          y: Math.max(8, Math.min(Math.round(event.clientY || 0), height - 220)),
          items: items
        }
      });
    }

    function openDialog(dialog) {
      closeMenu();
      patchView({ dialog: dialog, op: null, status: "" });
    }

    function closeDialog() {
      patchView({ dialog: null, op: null });
      if (restoreFocus && typeof restoreFocus.focus === "function") {
        try {
          restoreFocus.focus();
        } catch (error) {
          // Focus restoration is best effort.
        }
      }
      restoreFocus = null;
    }

    function setStatus(status) {
      patchView({ status: status || "" });
    }

    function setOpError(message) {
      patchView({ op: { busy: false, error: message || "" } });
    }

    function setOpDone(message) {
      patchView({ op: { busy: false, done: message || "" } });
    }

    /**
     * Run one asynchronous dialog action. Busy and error state live in the
     * operation record rather than the dialog object, so a progress update
     * never re-identifies the dialog (and never resets its typed input).
     */
    function withDialogAction(work) {
      patchView({ op: { busy: true, error: "", done: "" } });
      return Promise.resolve()
        .then(function () {
          return work();
        })
        .catch(function (error) {
          setOpError(errorText(error));
        });
    }

    // ---------------------------------------------------------------------
    // Host routes: session delete and workspace directory delete
    // ---------------------------------------------------------------------

    function hostEndpoint() {
      const globalValue = typeof window !== "undefined" ? window[HOST_GLOBAL] : null;
      if (!globalValue || typeof globalValue.token !== "string" || typeof globalValue.path !== "string") return null;
      return globalValue;
    }

    function postHost(path, body) {
      return new Promise(function (resolvePost, rejectPost) {
        const endpoint = hostEndpoint();
        if (!endpoint) {
          rejectPost(new Error(t("host.unavailable")));
          return;
        }
        window.fetch(path, {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "content-type": "application/json",
            [TOKEN_HEADER]: endpoint.token
          },
          body: JSON.stringify(body)
        })
          .then(function (response) {
            return response
              .json()
              .catch(function () {
                return null;
              })
              .then(function (payload) {
                const data = payload && typeof payload === "object" ? payload : {};
                resolvePost({ status: response.status, ok: response.ok, body: data });
              });
          })
          .catch(function () {
            rejectPost(new Error(t("host.unavailable")));
          });
      });
    }

    /**
     * Delete one session through the host route.
     *
     * The host distinguishes three outcomes and so must this function: files
     * removed (`removed: true`), nothing on disk to remove (`missing: true`),
     * and a failure (non-2xx). A session that never had files on disk must not
     * be reported as deleted — hiding it would claim a deletion that did not
     * happen.
     * @returns `{ removed: boolean, missing: boolean, body }`.
     */
    function hostDelete(sessionId) {
      const endpoint = hostEndpoint();
      if (!endpoint) return Promise.reject(new Error(t("host.unavailable")));
      return postHost(endpoint.path, { sessionId: sessionId }).then(function (result) {
        const body = result.body;
        if (result.ok && body.removed === true && body.complete === false) {
          // Some target could not be removed. Reporting success here is exactly
          // how "deleted N conversations" ended up next to a cache file that was
          // still on disk.
          const failed = Array.isArray(body.failures) ? body.failures : [];
          throw new Error(String((failed[0] && failed[0].error) || body.error || result.status));
        }
        if (result.ok && body.removed === true) return { removed: true, missing: false, body: body };
        if (result.ok && body.removed === false && body.missing === true) return { removed: false, missing: true, body: body };
        if (result.ok && body.removed === false && Array.isArray(body.paths) && body.paths.length === 0) {
          // Older hosts answered 200 without `missing`; an empty path list still
          // means "nothing was deleted", never "deleted".
          return { removed: false, missing: true, body: body };
        }
        const reason = body.error;
        if (reason === "not-archived") throw new Error(t("host.denied"));
        if (reason === "unauthorized" || reason === "host-unavailable" || reason === "invalid-home") throw new Error(t("host.unavailable"));
        if (Array.isArray(body.failures) && body.failures.length > 0) {
          throw new Error(String(body.failures[0].error || reason || result.status));
        }
        // Name the exact refusal instead of blaming a missing host: a 400 here
        // means the host answered and rejected the request (bad id, bad JSON,
        // oversized body), and the operator needs that code to fix the cause.
        if (typeof reason === "string" && reason !== "") throw new Error(format("host.refusedSession", { reason: reason }));
        throw new Error(t("host.unavailable") + " (" + result.status + ")");
      });
    }

    function hostWorkspaceDelete(workspaceId) {
      const endpoint = hostEndpoint();
      const path = endpoint && typeof endpoint.workspacePath === "string" ? endpoint.workspacePath : "";
      if (path === "") return Promise.reject(new Error(t("host.unavailable")));
      return postHost(path, { workspaceId: workspaceId }).then(function (result) {
        const body = result.body;
        if (result.ok && body.removed === true) return body;
        if (result.ok && body.error === "missing-directory") return body;
        if (body.error === "unauthorized" || body.error === "host-unavailable") throw new Error(t("host.unavailable"));
        if (body.error === "workspace-unknown") throw new Error(format("host.refused", { reason: "workspace-unknown" }));
        const reason = typeof body.detail === "string" && body.detail !== "" ? body.detail : String(body.error || result.status);
        throw new Error(format("host.refused", { reason: reason }));
      });
    }

    function hostWorkspaceInfo(workspace) {
      const endpoint = hostEndpoint();
      const roots = endpoint && Array.isArray(endpoint.allowedRoots) ? endpoint.allowedRoots : [];
      const path = workspace && typeof workspace.path === "string" ? workspace.path : "";
      const normalize = function (value) {
        return String(value || "").replace(/[\\/]+$/, "").replace(/\\/g, "/").toLowerCase();
      };
      // The roots are drives (and possibly operator-configured directories), and
      // the host admits any depth below them. Comparing only the parent segment
      // reported every real workspace ("D:\3333" under "D:\") as unsafe.
      const target = normalize(path);
      let rooted = path === "";
      for (let index = 0; index < roots.length; index += 1) {
        const root = normalize(roots[index]);
        if (root === "" || target === "") continue;
        if (target === root || target.indexOf(root + "/") === 0) {
          rooted = true;
          break;
        }
      }
      return {
        path: path,
        name: workspace && typeof workspace.title === "string" && workspace.title.trim() !== "" ? workspace.title : String(workspace && workspace.workspaceId),
        pathComplete: rooted,
        allowedRoots: roots,
        sessionCount: workspace ? sessionsOfWorkspace(workspace, true, true).length : 0
      };
    }

    // ---------------------------------------------------------------------
    // Actions: archive, restore, permanent delete, workspace delete
    // ---------------------------------------------------------------------

    function archiveOne(sessionId, title) {
      const workspacesService = api && api.workspaces;
      const uiWorkspace = api && api.uiWorkspace;
      const options = { stopActivity: true };
      let pending = null;
      if (uiWorkspace && typeof uiWorkspace.archiveSession === "function") pending = uiWorkspace.archiveSession(sessionId, options);
      else if (workspacesService && typeof workspacesService.archiveSession === "function") pending = workspacesService.archiveSession(sessionId, options);
      else pending = Promise.reject(new Error(t("error.generic")));
      return Promise.resolve(pending).then(function () {
        recordArchived([sessionId]);
        return { archived: true, warned: format("error.archiveActive", { title: title === undefined ? "" : title }) };
      });
    }

    /**
     * Registry session ids carry the `session-` prefix; row ids may come from
     * either list, so compare on the bare key.
     */
    function sessionKeyOf(id) {
      const value = typeof id === "string" ? id : "";
      return value.indexOf("session-") === 0 ? value.slice(8) : value;
    }

    /** Ids the registry already holds in the recycle bin, as bare keys. */
    function archivedKeySet() {
      const snapshot = workspacesSnapshot();
      const list = snapshot && Array.isArray(snapshot.archivedSessionIds) ? snapshot.archivedSessionIds : [];
      const set = {};
      list.forEach(function (id) {
        set[sessionKeyOf(id)] = true;
      });
      return set;
    }

    /**
     * Move sessions into the recycle bin before their files are deleted.
     *
     * The host route only deletes files of sessions it already lists as
     * archived — that guard is what stops a stray request from wiping a live
     * conversation. A workspace delete removes every conversation of that
     * workspace, archived or not, so the not-yet-archived ones have to be moved
     * into the bin first; without this step they simply failed with
     * `not-archived` after the directory was already gone.
     * @returns `{ failures }` — one entry per session that could not be archived.
     */
    function ensureArchived(rows) {
      const list = rows.slice();
      const failures = [];
      const step = function () {
        if (list.length === 0) return Promise.resolve({ failures: failures });
        const row = list.shift();
        return archiveOne(row.id, row.title)
          .catch(function (error) {
            failures.push(errorText(error));
          })
          .then(step);
      };
      return step();
    }

    function restoreOne(sessionId) {
      const uiWorkspace = api && api.uiWorkspace;
      const workspacesService = api && api.workspaces;
      let pending = null;
      if (uiWorkspace && typeof uiWorkspace.unarchiveSession === "function") pending = uiWorkspace.unarchiveSession(sessionId);
      else if (workspacesService && typeof workspacesService.unarchiveSession === "function") pending = workspacesService.unarchiveSession(sessionId);
      else pending = Promise.reject(new Error(t("error.generic")));
      return Promise.resolve(pending);
    }

    function restoreMany(ids) {
      const list = ids.slice();
      const failures = [];
      const step = function () {
        if (list.length === 0) {
          if (failures.length > 0) setStatus(failures.join("；"));
          return Promise.resolve();
        }
        const id = list.shift();
        return restoreOne(id)
          .catch(function (error) {
            failures.push(errorText(error));
          })
          .then(step);
      };
      return step();
    }

    /**
     * Permanently delete one session's logs and projection cache.
     *
     * Only a host answer of "files were removed" hides the session and counts
     * as a deletion. A session whose files were already gone is reported back
     * to the caller as `{ removed: false, missing: true }` and is *not* hidden:
     * the user asked for a deletion that did not happen, and the report has to
     * say so rather than claim success.
     */
    function deleteOnePermanently(sessionId) {
      return hostDelete(sessionId).then(function (result) {
        if (result && result.removed === true) {
          markRemoved(sessionId);
          return { removed: true, missing: false };
        }
        return { removed: false, missing: true };
      });
    }

    /**
     * Delete every given session, reporting the exact split between what was
     * removed, what had nothing on disk, and what failed (and why) instead of a
     * single generic failure.
     * @returns `{ done, missing, failures }`.
     */
    function deleteManyPermanently(ids) {
      const list = ids.slice();
      const failures = [];
      let done = 0;
      let missing = 0;
      const step = function () {
        if (list.length === 0) return Promise.resolve({ done: done, missing: missing, failures: failures.slice() });
        const id = list.shift();
        return deleteOnePermanently(id)
          .then(function (result) {
            if (result.removed) done += 1;
            else missing += 1;
          })
          .catch(function (error) {
            failures.push(errorText(error));
          })
          .then(step);
      };
      return step();
    }

    /**
     * Execute one planned permanent deletion.
     *
     * Whole-workspace groups go first: delete the directory on disk through the
     * host route, unregister the workspace, then delete the session logs and
     * projection caches of every session the plan grouped under it. Loose
     * sessions lose their logs and projection caches only; their workspace stays
     * on disk and registered.
     *
     * `workspaces` counts only the groups that are fully gone — directory
     * removed, registration released, and every one of their sessions deleted.
     * A group whose directory went but whose sessions partly failed is not
     * counted as a deleted workspace, because the user would otherwise read
     * "deleted 1 workspace" next to "failed 1".
     * @returns `{ done, missing, failures, workspaces, workspaceFailures }`.
     */
    function deletePlanned(plan) {
      const outcome = { done: 0, missing: 0, failures: [], workspaces: 0, workspaceFailures: [] };
      const groups = plan && Array.isArray(plan.workspaces) ? plan.workspaces : [];
      const looseRows = plan && Array.isArray(plan.loose) ? plan.loose : [];
      const step = function (index) {
        if (index >= groups.length) return Promise.resolve();
        const group = groups[index];
        const ids = (Array.isArray(group.rows) ? group.rows : []).map(function (row) {
          return row.id;
        });
        const settleSessions = function (diskOk) {
          return deleteManyPermanently(ids).then(function (result) {
            outcome.done += result.done;
            outcome.missing += result.missing;
            result.failures.forEach(function (reason) {
              outcome.failures.push(reason);
            });
            if (diskOk) {
              if (result.failures.length === 0) outcome.workspaces += 1;
              else
                outcome.workspaceFailures.push(
                  format("ws.sessionsFailed", { name: group.title || group.path || "", n: result.failures.length })
                );
            }
            return step(index + 1);
          });
        };
        const service = api && api.workspaces;
        const groupName = group.title || group.path || "";
        if (!service || typeof service.delete !== "function") {
          // Without the registration API nothing can be unregistered, and a
          // directory deleted now could never be undone. Say so before sending
          // any request instead of firing deletions that the host must refuse.
          outcome.workspaceFailures.push(format("ws.noService", { name: groupName }));
          return step(index + 1);
        }
        if (group.workspaceId === "") {
          return settleSessions(false);
        }
        const archivedSet = archivedKeySet();
        const unarchived = (Array.isArray(group.rows) ? group.rows : []).filter(function (row) {
          return !archivedSet[sessionKeyOf(row.id)];
        });
        const deleteGroup = function () {
          return hostWorkspaceDelete(group.workspaceId)
            .then(function () {
              try {
                return Promise.resolve(service.delete(group.workspaceId));
              } catch (error) {
                return Promise.reject(error);
              }
            })
            .then(function () {
              return settleSessions(true);
            })
            .catch(function (error) {
              // The registration itself may be gone; the directory and the
              // sessions are still cleaned up so the report matches the disk.
              outcome.workspaceFailures.push(errorText(error));
              return settleSessions(false);
            });
        };
        return ensureArchived(unarchived).then(function (archived) {
          if (archived.failures.length > 0) {
            // A conversation that cannot move into the recycle bin can never be
            // deleted by the host route, so this group is left untouched rather
            // than half-deleted. Skipping the report would repeat the old bug:
            // nothing happened, and the user was told nothing.
            //
            // The raw host error is not pushed into `outcome.failures`: that
            // list feeds the leading sentence, so the dialog opened with the
            // bare `archive is unavailable` and buried the explanation. The
            // per-workspace sentence below already says what happened and why.
            outcome.workspaceFailures.push(
              format("ws.archiveFailed", { name: groupName, n: archived.failures.length })
            );
            return step(index + 1);
          }
          return deleteGroup();
        });
      };
      return step(0).then(function () {
        return deleteManyPermanently(
          looseRows.map(function (row) {
            return row.id;
          })
        ).then(function (result) {
          outcome.done += result.done;
          outcome.missing += result.missing;
          result.failures.forEach(function (reason) {
            outcome.failures.push(reason);
          });
          return outcome;
        });
      });
    }

    /**
     * Human-readable report of one planned deletion.
     *
     * Every sentence is derived from what the host actually answered: sessions
     * whose files were removed and sessions that had nothing on disk are two
     * different outcomes and get two different sentences, and a workspace is
     * only called deleted when its directory, its registration and all of its
     * sessions are gone.
     */
    function deleteReport(result) {
      const parts = [];
      const missing = result.missing || 0;
      if (result.done > 0 && result.failures.length === 0) {
        parts.push(format("delete.done", { ok: result.done }));
      } else if (result.done > 0) {
        parts.push(
          format("delete.partial", { ok: result.done, bad: result.failures.length, reasons: result.failures.slice(0, 3).join("；") })
        );
      } else if (result.failures.length > 0) {
        parts.push(format("delete.allFailed", { reasons: result.failures.slice(0, 3).join("；") }));
      }
      if (missing > 0) parts.push(format("delete.nothingOnDisk", { n: missing }));
      if (result.workspaces > 0) parts.push(format("delete.wsDone", { n: result.workspaces }));
      if (result.workspaceFailures.length > 0) {
        parts.push(format("delete.wsFailed", { n: result.workspaceFailures.length, reasons: result.workspaceFailures.slice(0, 2).join("；") }));
      }
      // Anything really removed on disk only takes full effect after the host
      // restarts: it caches the session list and the sidebar counters.
      if (result.done > 0 || result.workspaces > 0) parts.push(t("delete.restartHint"));
      // Never answer "nothing to say": a plan that removed nothing and failed
      // nothing is exactly the case where the user must be told that the click
      // did not delete anything.
      if (parts.length === 0) parts.push(t("delete.nothingDone"));
      return parts.join(" ");
    }

    function openArchiveDialog(sessionId, title) {
      openDialog({ kind: "archive-session", sessionId: sessionId, title: title });
    }

    function rowsOfTargets(targets) {
      const sessionSnapshot = sessionsSnapshot();
      const byId = (sessionSnapshot && sessionSnapshot.byId) || {};
      return targets.map(function (target) {
        const row = target.ref || byId[target.sessionId] || null;
        return { id: target.sessionId, title: titleOf(row) };
      });
    }

    function groupOfWorkspace(workspace) {
      return {
        kind: "workspace",
        workspaceId: workspace && typeof workspace.workspaceId === "string" ? workspace.workspaceId : "",
        title: workspace ? workspace.title || workspace.path || workspace.workspaceId : "",
        path: workspace ? workspace.path || "" : "",
        rows: []
      };
    }

    function looseGroup() {
      return { kind: "loose", workspaceId: "", title: t("panel.groupUnknown"), path: "", rows: [] };
    }

    /**
     * Partition the permanent-delete targets into whole-workspace groups (disk
     * directory plus every session of that workspace) and loose sessions (logs
     * and projection cache only). `workspaceId` is present exactly when the
     * workspace row itself is part of the selection.
     *
     * A target may carry `sessionId: ""` when the caller only means "this whole
     * workspace" (the workspace's own dialog does): such a target opens the
     * group but contributes no row of its own — the workspace's sessions are
     * then filled in below from the registry.
     */
    function planDelete(targets) {
      const sessionSnapshot = sessionsSnapshot();
      const byId = (sessionSnapshot && sessionSnapshot.byId) || {};
      const workspaceSnapshot = workspacesSnapshot();
      const workspaceItems = workspaceSnapshot && Array.isArray(workspaceSnapshot.items) ? workspaceSnapshot.items : [];
      const workspaceGroups = [];
      const workspaceByKey = {};
      const loose = looseGroup();
      const seen = {};
      function rowFor(id) {
        const existing = byId[id];
        if (existing === undefined || existing === null) return null;
        return { id: id, title: titleOf(existing) };
      }
      function openGroup(workspaceId) {
        if (workspaceByKey[workspaceId]) return workspaceByKey[workspaceId];
        let item = null;
        for (let index = 0; index < workspaceItems.length; index += 1) {
          if (workspaceItems[index] && workspaceItems[index].workspaceId === workspaceId) {
            item = workspaceItems[index];
            break;
          }
        }
        const group = groupOfWorkspace(item);
        workspaceByKey[workspaceId] = group;
        workspaceGroups.push(group);
        return group;
      }
      (targets || []).forEach(function (target) {
        if (!target) return;
        const workspaceId = typeof target.workspaceId === "string" ? target.workspaceId : "";
        if (workspaceId !== "") {
          const group = openGroup(workspaceId);
          if (typeof target.sessionId !== "string" || target.sessionId === "") return;
          if (seen[target.sessionId]) return;
          seen[target.sessionId] = true;
          const row = rowFor(target.sessionId);
          if (row === null) return;
          const dup = group.rows.some(function (candidate) {
            return candidate.id === row.id;
          });
          if (!dup) group.rows.push(row);
          return;
        }
        if (typeof target.sessionId !== "string" || target.sessionId === "" || seen[target.sessionId]) return;
        seen[target.sessionId] = true;
        const row = rowFor(target.sessionId);
        if (row === null) return;
        const dup = loose.rows.some(function (candidate) {
          return candidate.id === row.id;
        });
        if (!dup) loose.rows.push(row);
      });
      workspaceGroups.forEach(function (group) {
        const workspace = group.workspaceId === "" ? null : findWorkspace(group.workspaceId);
        if (!workspace) return;
        sessionsOfWorkspace(workspace, true, true).forEach(function (session) {
          const dup = group.rows.some(function (candidate) {
            return candidate.id === session.id;
          });
          if (!dup) group.rows.push({ id: session.id, title: titleOf(session) });
        });
      });
      const all = [];
      workspaceGroups.forEach(function (group) {
        group.rows.forEach(function (row) {
          all.push(row.id);
        });
      });
      loose.rows.forEach(function (row) {
        all.push(row.id);
      });
      return { workspaces: workspaceGroups, loose: loose.rows.length > 0 ? loose.rows : [], all: all, looseOnly: workspaceGroups.length === 0 };
    }

    function openDeleteDialog(targets, scope, title) {
      const plan = planDelete(targets);
      if (plan.all.length === 0) {
        setStatus(t("error.nothingSelected"));
        return;
      }
      openDialog({
        kind: "delete",
        scope: scope,
        title: title === undefined ? "" : title,
        workspaces: plan.workspaces,
        loose: plan.loose,
        targets: targets.slice(),
        looseOnly: plan.looseOnly
      });
    }

    function openWorkspaceDialog(workspaceId) {
      const workspace = findWorkspace(workspaceId);
      if (!workspace) {
        setStatus(t("error.generic"));
        return;
      }
      openDialog({
        kind: "workspace",
        workspaceId: workspaceId,
        title: workspace.title || workspace.path || workspace.workspaceId,
        path: workspace.path || "",
        info: hostWorkspaceInfo(workspace)
      });
    }

    function findWorkspace(workspaceId) {
      const snapshot = workspacesSnapshot();
      const items = snapshot && Array.isArray(snapshot.items) ? snapshot.items : [];
      for (let index = 0; index < items.length; index += 1) {
        if (items[index] && items[index].workspaceId === workspaceId) return items[index];
      }
      return null;
    }

    /**
     * Delete one workspace — a thin wrapper over `planDelete` + `deletePlanned`
     * so the single-workspace path and the selection path run the same code.
     *
     * It used to have its own implementation that removed the directory and the
     * registration but silently left every session of the workspace on disk,
     * while the dialog claimed the sessions were gone. One implementation, one
     * truth: build the plan for the workspace row, run it, and report exactly
     * what `deletePlanned` measured.
     *
     * The order inside `deletePlanned` is fixed: the directory goes first
     * through the host route (which only admits a workspace the live registry
     * still names, and whose answer is the proof the disk is gone), then the
     * registration is released, then the sessions are deleted.
     */
    function deleteWorkspace(workspaceId) {
      const plan = planDelete([{ sessionId: "", workspaceId: workspaceId }]);
      return deletePlanned({ workspaces: plan.workspaces, loose: [] }).then(function (result) {
        if (result.workspaceFailures.length > 0) {
          // The dialog shows this string, so it has to carry what did happen:
          // the directory may already be gone even though the group failed, and
          // dropping `done`/`missing` would hide the part that is irreversible.
          // `deleteReport` already names the failing workspaces, so the reasons
          // are not appended a second time — the dialog used to print the same
          // failure sentence twice, with a raw error in between.
          throw new Error(deleteReport(result));
        }
        const report = deleteReport(result);
        setOpDone(report);
        return { disk: true, count: result.done, report: report };
      });
    }

    // ---------------------------------------------------------------------
    // Components
    // ---------------------------------------------------------------------

    function TrashGlyph() {
      return h(
        "svg",
        { className: "st_iconGlyph", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true" },
        h("path", { d: "M4 7h16" }),
        h("path", { d: "M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" }),
        h("path", { d: "M6 7l1 12.2A2 2 0 0 0 9 21h6a2 2 0 0 0 2-1.8L18 7" }),
        h("path", { d: "M10 11v6" }),
        h("path", { d: "M14 11v6" })
      );
    }

    function TrashPanelIcon(props) {
      useLocaleVersion();
      const sessions = useSessionStore();
      const workspaces = useWorkspaceStore();
      const view = trashView(sessions, workspaces);
      const size = props && typeof props.size === "number" ? props.size : 18;
      return h(
        "span",
        {
          className: "st_icon",
          "data-plugin": "session-trash",
          title: format("panel.badge", { n: view.total }),
          style: { width: String(size) + "px", height: String(size) + "px" },
          onContextMenu: function (event) {
            event.preventDefault();
            event.stopPropagation();
            openMenu(event, iconMenuItems(view));
          }
        },
        h(TrashGlyph)
      );
    }

    function iconMenuItems(view) {
      const ids = [];
      view.groups.forEach(function (group) {
        group.rows.forEach(function (row) {
          ids.push(row.id);
        });
      });
      return [
        {
          label: t("menu.open"),
          disabled: false,
          onSelect: function () {
            closeMenu();
            selectPanel();
          }
        },
        {
          label: t("menu.restoreAll"),
          disabled: view.total === 0,
          onSelect: function () {
            closeMenu();
            restoreMany(ids);
          }
        },
        { separator: true },
        {
          label: t("menu.emptyAll"),
          danger: true,
          disabled: view.total === 0,
          onSelect: function () {
            closeMenu();
            openDeleteDialog(
              ids.map(function (id) {
                return { sessionId: id, workspaceId: "" };
              }),
              "all",
              ""
            );
          }
        }
      ];
    }

    function selectPanel() {
      const layout = api && api.layout;
      if (!layout) return;
      try {
        if (typeof layout.selectPanel === "function") layout.selectPanel("session-trash");
        else if (typeof layout.openPanel === "function") layout.openPanel("session-trash");
      } catch (error) {
        // Selecting the panel is best effort; the row itself still selects.
      }
    }

    function closeNativeMenu() {
      try {
        const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true });
        document.dispatchEvent(event);
      } catch (error) {
        // Best effort.
      }
    }

    function menuFromHook(props) {
      if (!props || typeof props !== "object") return null;
      const hooks = props.hooks && typeof props.hooks === "object" ? props.hooks : null;
      if (hooks && typeof hooks.useMenuOpenState === "function") return hooks;
      if (typeof props.useMenuOpenState === "function") return { useMenuOpenState: props.useMenuOpenState };
      return null;
    }

    function SessionArchiveMenuItem(props) {
      useLocaleVersion();
      const meta = menuFromHook(props);
      let setMenuOpen = null;
      if (meta) {
        try {
          const pair = meta.useMenuOpenState();
          if (Array.isArray(pair) && typeof pair[1] === "function") setMenuOpen = pair[1];
        } catch (error) {
          setMenuOpen = null;
        }
      }
      const sessionId = props && typeof props.sessionId === "string" ? props.sessionId : "";
      const displayTitle = props && typeof props.displayTitle === "string" ? props.displayTitle : "";
      if (sessionId === "") return null;
      return h(
        "button",
        {
          type: "button",
          role: "menuitem",
          className: "st_menuItem",
          "data-plugin": "session-trash",
          onClick: function () {
            if (typeof setMenuOpen === "function") setMenuOpen(false);
            else closeNativeMenu();
            openArchiveDialog(sessionId, displayTitle);
          }
        },
        t("action.archive")
      );
    }

    function MenuOverlay() {
      useLocaleVersion();
      const view = useViewState();
      const menu = view.menu;
      const ref = React.useRef(null);
      React.useEffect(function () {
        if (!menu) return undefined;
        const onPointerDown = function (event) {
          if (ref.current && event.target && isElement(event.target) && ref.current.contains(event.target)) return;
          closeMenu();
        };
        const onKeyDown = function (event) {
          if (event.key === "Escape") closeMenu();
        };
        const onScrollOrResize = function () {
          closeMenu();
        };
        document.addEventListener("pointerdown", onPointerDown, true);
        document.addEventListener("keydown", onKeyDown, true);
        window.addEventListener("resize", onScrollOrResize);
        window.addEventListener("scroll", onScrollOrResize, true);
        return function () {
          document.removeEventListener("pointerdown", onPointerDown, true);
          document.removeEventListener("keydown", onKeyDown, true);
          window.removeEventListener("resize", onScrollOrResize);
          window.removeEventListener("scroll", onScrollOrResize, true);
        };
      }, [menu]);
      if (!menu) return null;
      const node = h(
        "div",
        {
          ref: ref,
          className: "st_menu",
          role: "menu",
          "data-plugin": "session-trash",
          style: { left: String(menu.x) + "px", top: String(menu.y) + "px" },
          onContextMenu: function (event) {
            event.preventDefault();
          }
        },
        menu.items.map(function (item, index) {
          if (item.separator) return h("div", { className: "st_menuSep", key: "sep-" + index });
          return h(
            "button",
            {
              key: "item-" + index,
              type: "button",
              role: "menuitem",
              className: "st_menuItem" + (item.danger ? " st_menuItem_danger" : ""),
              disabled: !!item.disabled,
              onClick: function () {
                if (item.disabled) return;
                try {
                  item.onSelect();
                } catch (error) {
                  setStatus(errorText(error));
                }
              }
            },
            item.label
          );
        })
      );
      return portal(node);
    }

    function portal(node) {
      if (typeof document === "undefined" || !document.body || !ReactDOM || typeof ReactDOM.createPortal !== "function") return node;
      return ReactDOM.createPortal(node, document.body);
    }

    function TitleList(rows) {
      const shown = rows.slice(0, TITLE_LIMIT);
      const rest = rows.length - shown.length;
      const items = shown.map(function (row) {
        return h("li", { key: row.id, title: row.title }, row.title);
      });
      if (rest > 0) items.push(h("li", { key: "__more", className: "st_more" }, format("delete.listMore", { n: rest })));
      return h("ul", { className: "st_list" }, items);
    }

    /** Full-screen backdrop; a click outside the panel is deliberately inert for destructive dialogs. */
    function DialogShell(props) {
      return h(
        "div",
        { className: "st_backdrop", "data-plugin": "session-trash" },
        h(
          "div",
          { className: "st_dialog", role: "dialog", "aria-modal": "true", "aria-label": props.label, "data-plugin": "session-trash" },
          props.children
        )
      );
    }

    /**
     * The acknowledgement block: one selectable and copyable statement, the
     * validity reminder outside the input, and one input that must match the
     * statement while no recent acknowledgement is remembered.
     */
    function AckBlock(props) {
      const phrase = ackPhrase();
      const inputRef = React.useRef(null);
      React.useEffect(function () {
        if (props.needInput && inputRef.current) {
          try {
            inputRef.current.focus();
          } catch (error) {
            // Focus is cosmetic.
          }
        }
      }, [props.needInput]);
      const statement = h(
        "div",
        { className: "st_ackRow" },
        h("div", { className: "st_ackText", "data-plugin": "session-trash" }, phrase),
        h("span", { className: "st_ackNote" }, t("delete.ackNote"))
      );
      if (!props.needInput) {
        return h(
          "div",
          { className: "st_ack" },
          statement,
          h("div", { className: "st_note" }, t("delete.ackRemembered")),
          h(
            "div",
            { className: "st_ackRow" },
            h(
              "button",
              {
                type: "button",
                className: "st_btn",
                disabled: props.busy,
                onClick: function () {
                  revokeAck();
                  props.onForget();
                }
              },
              t("delete.ackAgain")
            )
          )
        );
      }
      return h(
        "div",
        { className: "st_ack" },
        statement,
        h("input", {
          ref: inputRef,
          className: "st_input",
          type: "text",
          value: props.value,
          disabled: props.busy,
          placeholder: t("delete.ackInput"),
          "data-plugin": "session-trash",
          onChange: function (event) {
            props.onChange(event.target.value);
          }
        })
      );
    }

    function opErrorOf(op) {
      return op && typeof op.error === "string" && op.error !== "" ? op.error : "";
    }

    function opDoneOf(op) {
      return op && typeof op.done === "string" && op.done !== "" ? op.done : "";
    }

    function DialogActions(props) {
      const busy = !!(props.op && props.op.busy);
      return h(
        "div",
        { className: "st_dialogActions" },
        h("button", { type: "button", className: "st_btn", disabled: busy, onClick: closeDialog }, t("action.cancel")),
        h(
          "button",
          {
            type: "button",
            className: props.danger === false ? "st_btn" : "st_btn st_btn_danger",
            disabled: busy || props.disabled === true,
            onClick: function () {
              if (busy || props.disabled === true) return;
              props.onConfirm();
            }
          },
          busy ? t("busy") : props.label
        )
      );
    }

    /**
     * Whether the dialog component should ask for the phrase. Resolved once, when
     * the dialog subtree mounts: the 30-day stamp is read here and, when the user
     * has to type, it is written once the action succeeds.
     */
    function dialogNeedsPhrase() {
      return !ackWithin30Days();
    }

    function useAckState() {
      // Inside one open dialog the acknowledgement is granted when the phrase is
      // confirmed; the 30-day stamp only decides whether the input is asked for.
      // `forget` also withdraws the phrase for this dialog: an acknowledgement
      // stored by an earlier attempt never stands in for the one the user just
      // asked to give again.
      const [ack, setAck] = React.useState(dialogNeedsPhrase);
      const [input, setInput] = React.useState("");
      const needInput = ack;
      const matched = needInput && matchPhrase(input);
      function forget() {
        revokeAck();
        setAck(true);
        setInput("");
      }
      return { input: input, setInput: setInput, needInput: needInput, matched: matched, forget: forget };
    }

    /**
     * Record the 30-day acknowledgement only for an action that actually went
     * through: a refused or failed delete never buys the next one.
     */
    function settleAck(ack) {
      if (ack && ack.needInput && ack.matched) grantAck();
    }

    function ArchiveDialog(props) {
      const dialog = props.dialog;
      const op = props.op;
      const busy = !!(op && op.busy);
      return portal(
        h(
          DialogShell,
          { label: t("archive.title") },
          h("div", { className: "st_dialogTitle" }, t("archive.title")),
          h("div", { className: "st_dialogBody" }, format("archive.body", { title: dialog.title || t("panel.noTitle") })),
          opErrorOf(op) ? h("div", { className: "st_dialogError" }, t("error.prefix") + opErrorOf(op)) : null,
          h(DialogActions, {
            op: op,
            label: t("archive.confirm"),
            onConfirm: function () {
              withDialogAction(function () {
                return archiveOne(dialog.sessionId, dialog.title).then(function (result) {
                  closeDialog();
                  if (result && result.warned) setStatus(result.warned);
                });
              });
            },
            disabled: busy
          })
        )
      );
    }

    function WorkspaceDialog(props) {
      const dialog = props.dialog;
      const op = props.op;
      const busy = !!(op && op.busy);
      const done = opDoneOf(op);
      const ack = useAckState();
      const info = dialog.info || { name: dialog.title, path: dialog.path, sessionCount: 0, pathComplete: true };
      // A finished delete keeps the dialog open with the outcome, and offers the
      // one remaining choice: leave. "Cancel" would be a lie after the fact.
      if (done !== "") {
        return portal(
          h(
            DialogShell,
            { label: t("ws.title") },
            h("div", { className: "st_dialogTitle" }, t("ws.title")),
            h("div", { className: "st_note", "data-plugin": "session-trash" }, done),
            h(
              "div",
              { className: "st_dialogActions" },
              h("button", { type: "button", className: "st_btn", onClick: closeDialog }, t("action.done"))
            )
          )
        );
      }
      return portal(
        h(
          DialogShell,
          { label: t("ws.title") },
          h("div", { className: "st_dialogTitle" }, t("ws.title")),
          h("div", { className: "st_dialogWarn" }, t("ws.warn")),
          h("div", { className: "st_dialogBody" }, format("ws.name", { name: info.name || "" })),
          h("div", { className: "st_dialogBody" }, format("ws.path", { path: info.path || "" })),
          h("div", { className: "st_dialogBody" }, format("ws.count", { n: info.sessionCount })),
          h("div", { className: "st_dialogBody" }, t("delete.wsScope")),
          info.pathComplete ? null : h("div", { className: "st_dialogError" }, t("ws.pathUnsafe")),
          h(AckBlock, {
            busy: busy,
            needInput: ack.needInput,
            value: ack.input,
            onChange: ack.setInput,
            onForget: ack.forget
          }),
          opErrorOf(op) ? h("div", { className: "st_dialogError" }, t("error.prefix") + opErrorOf(op)) : null,
          h(DialogActions, {
            op: op,
            label: t("ws.confirm"),
            disabled: busy || (ack.needInput && !ack.matched),
            onConfirm: function () {
              if (ack.needInput && !ack.matched) return;
              withDialogAction(function () {
                return deleteWorkspace(dialog.workspaceId).then(function (outcome) {
                  settleAck(ack);
                  return outcome;
                });
              });
            }
          })
        )
      );
    }

    function DeleteDialog(props) {
      const dialog = props.dialog;
      const op = props.op;
      const busy = !!(op && op.busy);
      const ack = useAckState();
      const workspaceGroups = Array.isArray(dialog.workspaces) ? dialog.workspaces : [];
      const looseRows = Array.isArray(dialog.loose) ? dialog.loose : [];
      const total = workspaceGroups.reduce(function (sum, group) {
        return sum + group.rows.length;
      }, 0) + looseRows.length;
      const sections = [];
      workspaceGroups.forEach(function (group) {
        sections.push(
          h(
            "div",
            { className: "st_section", key: "ws-" + group.workspaceId },
            h("div", { className: "st_sectionTitle" }, t("ws.title") + "：" + group.title),
            h("div", { className: "st_dialogBody" }, format("ws.path", { path: group.path || "" })),
            h("div", { className: "st_dialogBody" }, format("ws.count", { n: group.rows.length })),
            h("div", { className: "st_dialogBody" }, t("delete.wsScope")),
            TitleList(group.rows)
          )
        );
      });
      if (looseRows.length > 0) {
        sections.push(
          h(
            "div",
            { className: "st_section", key: "loose" },
            h("div", { className: "st_sectionTitle" }, t("panel.deleteSelected") + "：" + String(looseRows.length)),
            h("div", { className: "st_dialogBody" }, t("delete.scope")),
            TitleList(looseRows)
          )
        );
      }
      // Whole-workspace groups are only produced when the workspace row itself
      // was selected. Say so explicitly: a session ticked inside the recycle bin
      // never turns into a workspace delete, and the user should not have to
      // infer that from the wording.
      if (workspaceGroups.length > 0) {
        sections.push(h("div", { className: "st_note", key: "ws-scope-note" }, t("delete.wsSelectionNote")));
      }
      return portal(
        h(
          DialogShell,
          { label: t("delete.title") },
          h("div", { className: "st_dialogTitle" }, t("delete.title")),
          h("div", { className: "st_dialogWarn" }, t("delete.warn")),
          h(
            "div",
            { className: "st_dialogBody" },
            workspaceGroups.length > 0 && looseRows.length > 0
              ? t("delete.scopeMixed")
              : workspaceGroups.length > 0
                ? t("delete.wsScope")
                : t("delete.scope")
          ),
          h("div", { className: "st_dialogBody" }, format("delete.count", { n: total })),
          // One reminder for every case: it describes what happens after the
          // delete, so it cannot claim an outcome that has not happened yet.
          h("div", { className: "st_note" }, t("delete.restartHint")),
          sections,
          h(AckBlock, {
            busy: busy,
            needInput: ack.needInput,
            value: ack.input,
            onChange: ack.setInput,
            onForget: ack.forget
          }),
          opErrorOf(op) ? h("div", { className: "st_dialogError" }, t("error.prefix") + opErrorOf(op)) : null,
          opDoneOf(op) ? h("div", { className: "st_note" }, opDoneOf(op)) : null,
          h(DialogActions, {
            op: op,
            label: t("delete.confirm"),
            disabled: busy || (ack.needInput && !ack.matched),
            onConfirm: function () {
              if (ack.needInput && !ack.matched) return;
              withDialogAction(function () {
                return deletePlanned({ workspaces: dialog.workspaces, loose: dialog.loose }).then(function (result) {
                  if (result.failures.length > 0 || result.workspaceFailures.length > 0) {
                    // A partly failed run is not an acknowledgement of a
                    // successful deletion; the stamp stays where it was.
                    setOpDone(deleteReport(result));
                    return;
                  }
                  settleAck(ack);
                  const report = deleteReport(result);
                  setOpDone(report);
                  closeDialog();
                  // closeDialog clears the footer status, so set it afterwards to
                  // keep the restart reminder visible once the dialog is gone.
                  setStatus(report);
                });
              });
            }
          })
        )
      );
    }

    function DialogOverlay() {
      useLocaleVersion();
      const view = useViewState();
      const dialog = view.dialog;
      React.useEffect(function () {
        if (!dialog) return undefined;
        const onKeyDown = function (event) {
          if (event.key === "Escape" && !busyNow()) closeDialog();
        };
        document.addEventListener("keydown", onKeyDown, true);
        return function () {
          document.removeEventListener("keydown", onKeyDown, true);
        };
      }, [dialog]);
      if (!dialog) return null;
      if (dialog.kind === "archive-session") return h(ArchiveDialog, { key: "archive-session", dialog: dialog, op: view.op });
      if (dialog.kind === "workspace") return h(WorkspaceDialog, { key: "workspace", dialog: dialog, op: view.op });
      if (dialog.kind === "delete") return h(DeleteDialog, { key: "delete", dialog: dialog, op: view.op });
      return null;
    }

    /**
     * Selection lives at module scope, not in the panel component: the panel is
     * a slot-registered entry and a slot owner may re-mount it (key/context
     * change) between the click that ticks a row and the click that acts on it,
     * which silently emptied a component-held selection. One module-scope store
     * keeps the ticks and the act that reads them in the same generation.
     */
    let selectionState = [];

    function readSelection() {
      return selectionState;
    }

    function writeSelection(next) {
      selectionState = next.slice();
      emitView();
    }

    function useSelection() {
      const [value, setValue] = React.useState(readSelection);
      React.useEffect(function () {
        const listener = function () {
          setValue(readSelection());
        };
        viewListeners.add(listener);
        listener();
        return function () {
          viewListeners.delete(listener);
        };
      }, []);
      return value;
    }

    function TrashPanel(props) {
      useLocaleVersion();
      const sessions = useSessionStore();
      const workspaces = useWorkspaceStore();
      const view = trashView(sessions, workspaces);
      const state = useViewState();
      const selection = useSelection();
      const selectionSet = React.useMemo(function () {
        const set = {};
        selection.forEach(function (id) {
          set[id] = true;
        });
        return set;
      }, [selection]);
      // Ticks a row that left the visible list can be re-read later; `selected`
      // is what the buttons act on, so it must not depend on this render's list.
      const visibleSet = React.useMemo(function () {
        const set = {};
        view.groups.forEach(function (group) {
          group.rows.forEach(function (row) {
            if (!removedSet()[row.id]) set[row.id] = true;
          });
        });
        return set;
      }, [view]);
      const visibleIds = React.useMemo(function () {
        return Object.keys(visibleSet);
      }, [visibleSet]);
      const selected = selection.filter(function (id) {
        return !removedSet()[id];
      });
      const allSelected = visibleIds.length > 0 && visibleIds.every(function (id) {
        return !!selectionSet[id];
      });
      const busy = !!(state.op && state.op.busy);

      function toggleOne(id) {
        // Always derive the next selection from the module-scope value: two
        // clicks in one React batch share this render's closure, so a stale
        // `selection` here would drop the first tick.
        const current = readSelection();
        if (selectionSet[id]) {
          writeSelection(current.filter(function (value) {
            return value !== id;
          }));
          return;
        }
        writeSelection(current.concat([id]));
      }

      function selectAll() {
        writeSelection(visibleIds.slice());
      }

      function clearSelection() {
        writeSelection([]);
      }

      function restoreSelected() {
        if (selected.length === 0) {
          setStatus(t("error.nothingSelected"));
          return;
        }
        writeSelection([]);
        restoreMany(selected);
      }

      /**
       * Target for one row ticked in this panel. A row ticked in the recycle
       * bin's session list is a session-only delete: its logs and projection
       * cache go, its workspace stays on disk. Deleting a whole workspace from
       * here is a separate, explicit action (the workspace row's own menu), so
       * a session row never carries a `workspaceId`.
       */
      function sessionTarget(id) {
        return { sessionId: id, workspaceId: "" };
      }

      function deleteSelected() {
        // Never trust this render's captured value: React 18 batches updates and
        // a slot owner may rebuild the entry between the click that ticks a row
        // and the click that acts on it, which is exactly how a real selection
        // turned into "nothing selected". Resolve the ids at click time.
        const live = readSelection();
        const rowsById = {};
        view.groups.forEach(function (group) {
          group.rows.forEach(function (row) {
            rowsById[row.id] = row;
          });
        });
        const targets = live
          .filter(function (id) {
            return !removedSet()[id];
          })
          .map(function (id) {
            // A ticked row that has meanwhile left the visible list is not a
            // deletable target; the rest keep the row they were ticked from.
            const row = rowsById[id] || (props && Array.isArray(props.visibleRows) ? null : null);
            if (row === null || row === undefined) return null;
            return sessionTarget(id);
          })
          .filter(function (target) {
            return target !== null;
          });
        if (targets.length === 0) {
          setStatus(t("error.nothingSelected"));
          return;
        }
        openDeleteDialog(targets, "selected", "");
      }

      function groupMenu(group, event) {
        openMenu(event, [
          {
            label: t("group.restore"),
            onSelect: function () {
              closeMenu();
              restoreMany(group.rows.map(function (row) { return row.id; }));
            }
          },
          {
            label: t("group.delete"),
            danger: true,
            onSelect: function () {
              closeMenu();
              openDeleteDialog(
                group.rows.map(function (row) {
                  return sessionTarget(row.id);
                }),
                "group",
                group.title
              );
            }
          }
        ]);
      }

      function rowMenu(row, event) {
        openMenu(event, [
          {
            label: t("row.restore"),
            onSelect: function () {
              closeMenu();
              restoreMany([row.id]);
            }
          },
          {
            label: t("row.delete"),
            danger: true,
            onSelect: function () {
              closeMenu();
              openDeleteDialog([sessionTarget(row.id)], "single", row.title);
            }
          }
        ]);
      }

      function restoreAll() {
        restoreMany(visibleIds);
      }

      const toolbar = h(
        "div",
        { className: "st_toolbar" },
        h("button", { type: "button", className: "st_btn", disabled: busy || visibleIds.length === 0, onClick: allSelected ? clearSelection : selectAll }, allSelected ? t("panel.clearSelection") : t("panel.selectAll")),
        h(
          "button",
          { type: "button", className: "st_btn", disabled: busy || selected.length === 0, onClick: restoreSelected },
          t("panel.restoreSelected")
        ),
        h(
          "button",
          {
            type: "button",
            className: "st_btn st_btn_danger",
            disabled: busy || selected.length === 0,
            onClick: deleteSelected
          },
          t("panel.deleteSelected")
        ),
        h("span", { className: "st_spacer" }),
        h("span", { className: "st_count" }, selected.length > 0 ? format("panel.selected", { n: selected.length }) : "")
      );

      return h(
        "div",
        { className: "st_panel", "data-plugin": "session-trash" },
        h(
          "div",
          { className: "st_header" },
          h("span", { className: "st_title" }, t("panel.title")),
          h("span", { className: "st_count" }, format("panel.count", { n: view.total })),
          h("span", { className: "st_spacer" }),
          h("button", { type: "button", className: "st_btn", disabled: busy || view.total === 0, onClick: restoreAll }, t("menu.restoreAll"))
        ),
        h("div", { className: "st_dialogBody" }, t("panel.hint")),
        toolbar,
        h(
          "div",
          { className: "st_body" },
          view.groups.length === 0
            ? h("div", { className: "st_empty" }, t("panel.empty"))
            : view.groups.map(function (group) {
                return h(
                  "div",
                  { className: "st_group", key: group.key },
                  h(
                    "div",
                    {
                      className: "st_groupHead",
                      onContextMenu: function (event) {
                        event.preventDefault();
                        groupMenu(group, event);
                      }
                    },
                    h("span", { className: "st_groupTitle", title: group.title }, group.title),
                    group.path ? h("span", { className: "st_groupPath", title: group.path }, group.path) : null,
                    h("span", { className: "st_count" }, String(group.rows.length))
                  ),
                  group.rows.map(function (row) {
                    return h(
                      "div",
                      {
                        className: "st_row",
                        key: row.id,
                        onContextMenu: function (event) {
                          event.preventDefault();
                          rowMenu(row, event);
                        }
                      },
                      h("input", {
                        className: "st_check",
                        type: "checkbox",
                        checked: !!selectionSet[row.id],
                        disabled: busy,
                        onChange: function () {
                          toggleOne(row.id);
                        }
                      }),
                      h(
                        "div",
                        { className: "st_rowText" },
                        h("div", { className: "st_name", title: row.title }, row.title),
                        h(
                          "div",
                          { className: "st_meta" },
                          h("span", null, t("panel.archivedAt") + " " + formatTime(row.archivedAt)),
                          row.running ? h("span", { className: "st_chip st_chip_on" }, t("panel.running")) : null
                        )
                      )
                    );
                  })
                );
              })
        ),
        state.status ? h("div", { className: "st_status" }, t("error.prefix") + state.status) : null
      );
    }

    // ---------------------------------------------------------------------
    // Workspace row right-click (capture phase on document)
    // ---------------------------------------------------------------------

    function onDocumentContextMenu(event) {
      if (!event || !isElement(event.target)) return;
      const target = event.target;
      if (target.closest('[data-plugin="session-trash"]')) return;
      const row = target.closest('[role="treeitem"][data-row-key]');
      if (!row) return;
      const key = row.getAttribute("data-row-key") || "";
      if (key.indexOf("workspace:") !== 0) return;
      const workspaceId = key.slice("workspace:".length);
      if (workspaceId === "") return;
      event.preventDefault();
      event.stopPropagation();
      openWorkspaceDialog(workspaceId);
    }

    // ---------------------------------------------------------------------
    // Styles and plugin wiring
    // ---------------------------------------------------------------------

    function installStyles() {
      if (typeof document === "undefined") return function () {};
      if (document.getElementById(STYLE_ID)) return function () {};
      const element = document.createElement("style");
      element.id = STYLE_ID;
      element.textContent = styleText;
      document.head.appendChild(element);
      return function () {
        if (element.parentNode) element.parentNode.removeChild(element);
      };
    }

    const inject = ["sessions", "uiWorkspace", "workspaces", "slots", "layout", "locale"];

    function apply(ctx) {
      api = {
        sessions: ctx.sessions,
        uiWorkspace: ctx.uiWorkspace,
        workspaces: ctx.workspaces,
        slots: ctx.slots,
        layout: ctx.layout,
        locale: ctx.locale,
        t: ctx.locale.bind(NS)
      };
      ctx.effect(function () {
        const dispose = ctx.locale.register(NS, { zh: zh, en: en });
        return function () {
          if (typeof dispose === "function") dispose();
        };
      }, "session-trash: dictionaries");
      ctx.effect(function () {
        return installStyles();
      }, "session-trash: styles");
      ctx.slots.inject("sidebar.workspaces.session.menu.item", function () {
        return ctx.slots.register(
          {
            name: "sidebar.workspaces.session.menu.item",
            id: "session-trash-archive",
            order: 500,
            locale: NS,
            inject: function () {
              return {};
            }
          },
          SessionArchiveMenuItem
        );
      });
      ctx.slots.inject("sidebar.panellist", function () {
        return ctx.slots.register(
          {
            name: "sidebar.panellist",
            id: "session-trash",
            order: 70,
            locale: NS,
            label: function () {
              return t("panel.title");
            },
            inject: function () {
              return {};
            }
          },
          TrashPanelIcon
        );
      });
      ctx.slots.inject("main", function () {
        return ctx.slots.register({ name: "main", key: "session-trash", locale: NS }, TrashPanel);
      });
      ctx.slots.inject("shell.overlay", function () {
        return ctx.slots.register({ name: "shell.overlay", id: "session-trash-menu" }, MenuOverlay);
      });
      ctx.slots.inject("shell.overlay", function () {
        return ctx.slots.register({ name: "shell.overlay", id: "session-trash-dialog" }, DialogOverlay);
      });
      ctx.effect(function () {
        if (typeof document === "undefined") return function () {};
        document.addEventListener("contextmenu", onDocumentContextMenu, true);
        return function () {
          document.removeEventListener("contextmenu", onDocumentContextMenu, true);
        };
      }, "session-trash: workspace row contextmenu");
    }

    /**
     * Detach the Client half: drop the applied services, the UI state and the
     * injected stylesheet, so a reloaded module starts from a clean slate.
     */
    function cleanup() {
      viewState = { menu: null, dialog: null, op: null, status: "" };
      api = null;
      restoreFocus = null;
      if (typeof document !== "undefined" && document && typeof document.getElementById === "function") {
        const style = document.getElementById(STYLE_ID);
        if (style && style.parentNode) style.parentNode.removeChild(style);
      }
    }

    return {
      inject: inject,
      apply: apply,
      cleanup: cleanup,
      __test: {
        ackPhrase: ackPhrase,
        matchPhrase: matchPhrase,
        ackWithin30Days: ackWithin30Days,
        grantAck: grantAck,
        revokeAck: revokeAck,
        ackDaysLeft: ackDaysLeft,
        trashView: trashView,
        planDelete: planDelete,
        deleteReport: deleteReport,
        deletePlanned: deletePlanned,
        deleteWorkspace: deleteWorkspace,
        hostWorkspaceInfo: hostWorkspaceInfo,
        archiveOne: archiveOne,
        hostDelete: hostDelete,
        openDeleteDialog: openDeleteDialog,
        openWorkspaceDialog: openWorkspaceDialog,
        openArchiveDialog: openArchiveDialog,
        closeDialog: closeDialog,
        readSelection: readSelection,
        writeSelection: writeSelection,
        showRowDelete: function (id) {
          openDeleteDialog([{ sessionId: id, workspaceId: "" }], "single", "");
        },
        release: function () {
          viewState = { menu: null, dialog: null, op: null, status: "" };
          selectionState = [];
          api = null;
          restoreFocus = null;
        }
      }
    };
  }
});
