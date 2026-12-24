"use strict";
/**
 * Keeps Netlify's static copy of the blog up to date.
 *
 * The public blog (/blog) is served by Netlify as plain files built from this
 * server's data, so it stays online when this server is asleep or down. After
 * any change to articles or categories, and when a scheduled article's publish
 * time arrives, this asks Netlify to rebuild by calling the site's build hook
 * (NETLIFY_BUILD_HOOK). Without a hook configured it does nothing.
 */
const { now } = require("../db");

const SYNC_KEY = "static_blog_synced_at";

function createStaticBlog(cfg, db, opts = {}) {
  const hook = cfg.netlifyBuildHook;
  const delay = opts.delayMs !== undefined ? opts.delayMs : 20000; // groups a burst of edits into one rebuild
  const checkEvery = opts.checkEveryMs || 10 * 60 * 1000;
  const doFetch = opts.fetch || ((...a) => fetch(...a));
  let timer = null;
  let pendingReason = "";

  const getSynced = () => {
    const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(SYNC_KEY);
    return row ? row.value : null;
  };
  const setSynced = (iso) => {
    db.prepare("INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at")
      .run(SYNC_KEY, iso, iso);
  };

  async function fire() {
    timer = null;
    const reason = pendingReason || "Blog updated";
    pendingReason = "";
    const startedAt = now();
    try {
      const url = hook + (hook.includes("?") ? "&" : "?") + "trigger_title=" + encodeURIComponent(reason);
      const res = await doFetch(url, { method: "POST", signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error(`build hook answered ${res.status}`);
      setSynced(startedAt);
    } catch (err) {
      console.warn("[static-blog] could not ask Netlify to rebuild the blog:", err.message);
    }
  }

  /** Ask for a rebuild soon (several calls in a row lead to one rebuild). */
  function trigger(reason) {
    if (!hook) return false;
    pendingReason = reason || pendingReason;
    if (timer) clearTimeout(timer);
    timer = setTimeout(fire, delay);
    if (timer.unref) timer.unref();
    return true;
  }

  /** A scheduled article went live since the last rebuild → rebuild. */
  function checkScheduled() {
    if (!hook) return false;
    const since = getSynced();
    if (!since) {
      setSynced(now());
      return false;
    }
    const due = db.prepare(`SELECT COUNT(*) AS n FROM blog_posts WHERE status = 'published' AND deleted_at IS NULL
      AND published_at > ? AND published_at <= ?`).get(since, now()).n;
    return due ? trigger("Scheduled article published") : false;
  }

  let interval = null;
  function start() {
    if (!hook || interval) return;
    checkScheduled();
    interval = setInterval(checkScheduled, checkEvery);
    if (interval.unref) interval.unref();
  }
  function stop() {
    if (timer) clearTimeout(timer);
    if (interval) clearInterval(interval);
    timer = interval = null;
  }

  return { enabled: !!hook, trigger, checkScheduled, start, stop, flush: () => (timer ? (clearTimeout(timer), fire()) : Promise.resolve()) };
}

module.exports = { createStaticBlog, SYNC_KEY };
