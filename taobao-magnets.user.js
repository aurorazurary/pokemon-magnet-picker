// ==UserScript==
// @name         宝可梦冰箱贴 加购
// @namespace    pokemon-magnet-picker
// @version      1.0
// @description  把选好的冰箱贴加入淘宝购物车，或读取购物车里的冰箱贴。不会付款。
// @homepageURL  https://pokemon-magnet-picker.pages.dev/
// @updateURL    https://pokemon-magnet-picker.pages.dev/taobao-magnets.user.js
// @downloadURL  https://pokemon-magnet-picker.pages.dev/taobao-magnets.user.js
// @match        https://detail.tmall.com/item.htm*
// @match        https://cart.taobao.com/*
// @match        https://world.taobao.com/cart/*
// @grant        none
// @run-at       document-idle
// @noframes
// ==/UserScript==
(function () {
  "use strict";
  if (window.__magnets) return; window.__magnets = true;
  const IDS = ["1107269176862","1107270656171","1104087187552","1104087579365","1106174197227","1104089487981","1104090351137","1105045518157","1105045814804","1104090495832","1106176533184","1107275672048","1105046366493"];
  const VERSION = "1.0", REPORT_URL = ""; // filled in once the report helper is online (server/README.md)
  const JOB = "magnets-job", LOG = "magnets-log", WAIT = 3000;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (f, ms) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) { const v = f(); if (v) return v; } return null; };
  const b36 = s => Number(s).toString(36);

  // ---- log: magnet names and results only, never the account, address or cart total ----
  const readLog = () => { try { return JSON.parse(localStorage.getItem(LOG)) || []; } catch { return []; } };
  const log = (...x) => { try { localStorage.setItem(LOG, JSON.stringify([...readLog(), [new Date().toISOString().slice(0, 19), ...x]].slice(-400))); } catch {} };
  const report = why => ({ from: "script", version: VERSION, why, browser: navigator.userAgent, page: location.pathname + "?id=" + (new URLSearchParams(location.search).get("id") || ""), log: readLog().slice(-150) });
  const send = why => async e => {
    const b = e.target, body = JSON.stringify(report(why)); b.disabled = true;
    if (!REPORT_URL) { b.textContent = await copy(body) ? "已复制" : "未复制"; return; }
    try { const r = await fetch(REPORT_URL, { method: "POST", body, credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw 0; b.textContent = "已提交"; }
    catch { b.textContent = "提交失败"; b.disabled = false; }
  };
  const SEND = REPORT_URL ? "提交错误" : "复制错误";

  // ---- panel ----
  const box = document.createElement("div");
  box.id = "magnets-panel";
  box.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483647;width:230px;padding:14px;border-radius:12px;background:#fff;color:#212121;font:14px/1.5 system-ui,'Microsoft YaHei',sans-serif;box-shadow:0 4px 20px #0003;border-top:5px solid #dc0a2d";
  const show = (text, buttons = []) => {
    box.replaceChildren();
    const p = document.createElement("div"); p.style.cssText = "white-space:pre-line;max-height:40vh;overflow:auto"; p.textContent = text; box.append(p);
    const row = document.createElement("div"); row.style.cssText = "display:flex;gap:8px;margin-top:10px";
    for (const [label, fn] of buttons) {
      const b = document.createElement("button"); b.textContent = label; b.onclick = fn;
      b.style.cssText = "flex:1;padding:7px 4px;border:0;border-radius:8px;background:#dc0a2d;color:#fff;font:600 14px system-ui;cursor:pointer"; row.append(b);
    }
    if (buttons.length) box.append(row);
    if (!box.isConnected) document.body.append(box);
  };
  const copy = async t => { try { await navigator.clipboard.writeText(t); return true; } catch { prompt("", t); return false; } };

  /** Taobao is showing a puzzle or login. The script never tries to get past it; the person does it. */
  const visible = e => e && e.getClientRects().length > 0;
  const blocked = () => [...document.querySelectorAll('iframe[src*="punish"],iframe[src*="captcha"],#nocaptcha,.nc-container,#baxia-dialog-content')].some(visible) || /login\.(taobao|tmall)/.test(location.host);

  // ---- cart page: read the magnets in the cart ----
  if (/cart/.test(location.hostname + location.pathname) && location.hostname !== "detail.tmall.com") {
    const found = new Map(), rows = new Set();
    const grab = () => {
      for (const a of document.querySelectorAll('a[href*="item.htm"]')) {
        const u = new URL(a.href), id = u.searchParams.get("id"), sku = u.searchParams.get("skuId"), key = id + "_" + sku;
        if (rows.has(key)) continue;
        // Recommendations at the bottom have links too; only a real cart row has its own tick box.
        let r = a; for (let i = 0; i < 12 && r && !r.querySelector("input[type=checkbox]"); i++) r = r.parentElement;
        if (!r || r.querySelectorAll("input[type=checkbox]").length !== 1) continue;
        rows.add(key); if (IDS.includes(id) && sku) found.set(sku, id);
      }
    };
    const read = async () => {
      found.clear(); rows.clear(); scrollTo(0, 0); await sleep(500);
      const total = +(document.body.innerText.match(/全部商品\((\d+)\)/) || [])[1] || Infinity;
      for (let i = 0, idle = 0; i < 300 && idle < 12 && rows.size < total; i++) {
        if (blocked()) { log("cart check shown"); return show("淘宝需要验证", [["重新读取", read]]); }
        const n = rows.size; grab(); idle = rows.size > n ? 0 : idle + 1;
        show(`读取中 ${found.size}`); scrollBy(0, innerHeight * 0.9); await sleep(350);
      }
      scrollTo(0, 0);
      if (!rows.size) { log("cart empty or not loaded"); return show("购物车读取失败", [["重新读取", read], [SEND, send("cart not loaded")]]); }
      const code = "PKC1|" + [...found.keys()].map(b36).join(",");
      window.__magnetsCode = code;
      log("read cart", found.size, "rows", rows.size, "of", total);
      if (total !== Infinity && rows.size < total) return show(`冰箱贴 ${found.size} 个\n购物车只读到 ${rows.size}/${total}`, [["复制", () => copy(code)], ["重新读取", read], [SEND, send("cart not fully read")]]);
      show(`冰箱贴 ${found.size} 个`, [["复制", async e => { if (await copy(code)) e.target.textContent = "已复制"; }], ["重新读取", read]]);
    };
    show("宝可梦冰箱贴", [["读取购物车", read]]);
    return;
  }

  // ---- listing page: add the chosen magnets ----
  const load = () => { try { return JSON.parse(sessionStorage.getItem(JOB)); } catch { return null; } };
  const store = j => j ? sessionStorage.setItem(JOB, JSON.stringify(j)) : sessionStorage.removeItem(JOB);
  const parse = h => {
    const m = h.match(/#magnets=([\w:;,]+)/); if (!m) return null;
    const todo = m[1].split(";").flatMap(g => { const [id, k] = g.split(":"); return IDS.includes(id) && k ? k.split(",").map(x => [id, String(parseInt(x, 36))]) : []; });
    return todo.length ? { todo, total: todo.length, ok: 0, bad: [], running: false } : null;
  };
  // Taobao removes the # part from the address while loading; the browser's page-load record still has it.
  const fresh = parse(location.hash) || parse(performance.getEntriesByType("navigation")[0]?.name || "");
  if (fresh) { store(fresh); if (location.hash) history.replaceState(null, "", location.pathname + location.search); }
  let job = load(); if (!job) return;

  /** This page's own list of options: magnet id -> the option's id on the page, and its name. */
  const options = () => {
    const d = window.__ICE_APP_CONTEXT__?.loaderData, res = d && Object.values(d).map(x => x?.data?.res).find(x => x?.skuBase);
    if (!res) return null;
    const name = Object.fromEntries(res.skuBase.props[0].values.map(v => [v.vid, v.name]));
    return new Map(res.skuBase.skus.map(s => { const vid = s.propPath.split(":")[1]; return [String(s.skuId), { vid, name: name[vid] }]; }));
  };
  const leaf = re => [...document.querySelectorAll("div,span,button,a")].find(e => !e.children.length && re.test(e.textContent.trim()) && visible(e));
  const DONE = /^成功加入购物车$/, FAIL = /(限购|上限|超出|售罄|库存不足|已满|失败|稍后再试|已下架|不能购买|无法购买)/;
  const addButton = () => [...document.querySelectorAll("button")].find(b => b.innerText.trim().startsWith("加入购物车"));
  const closeDone = async () => { const b = leaf(/^继续购物$/); if (b) { b.click(); await until(() => !leaf(DONE), 4000); } };

  /** "" when added, otherwise the reason. */
  async function add(o) {
    await closeDone();
    const el = await until(() => document.querySelector(`[class*="valueItem--"][data-vid="${o.vid}"]`), 6000);
    if (!el) return "找不到";
    if (el.dataset.disabled === "true") return "无货";
    if (!/isSelected/.test(el.className)) { el.click(); if (!await until(() => /isSelected/.test(el.className), 4000)) return "选不中"; }
    const b = addButton(); if (!b || b.disabled) return "不能加购";
    let said = "";
    const mo = new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) { const t = (n.innerText || n.textContent || "").trim(); if (t && t.length < 60 && !box.contains(n) && FAIL.test(t)) said = t.split("\n")[0]; } });
    mo.observe(document.body, { childList: true, subtree: true });
    b.click();
    const r = await until(() => blocked() ? "B" : leaf(DONE) ? "OK" : said, 9000);
    mo.disconnect();
    return r === "OK" ? "" : r === "B" ? "B" : r || "没有反应";
  }

  let stop = false;
  const pageId = () => new URLSearchParams(location.search).get("id");
  const state = () => `${job.ok + job.bad.length}/${job.total}`;
  const pause = (msg, error) => { job.running = false; store(job); log("paused", msg, state()); show(`${msg}\n${state()}`, [["继续", () => go()], ["取消", () => { store(null); box.remove(); }], ...(error ? [[SEND, send(msg)]] : [])]); };
  const finish = () => {
    store(null); log("finished", job.ok, "ok", job.bad.length, "failed");
    show(`已加购 ${job.ok} 个` + (job.bad.length ? `\n失败 ${job.bad.length} 个\n` + job.bad.map(b => `${b[1]}：${b[2]}`).join("\n") : ""), [["去购物车", () => location.href = "https://cart.taobao.com/cart.htm"], ["关闭", () => box.remove()], ...(job.bad.length ? [[SEND, send("some magnets failed")]] : [])]);
    window.__magnetsResult = job;
  };
  async function run() {
    stop = false; job.running = true; store(job); log("page", pageId(), state());
    if (job.todo.length && job.todo[0][0] !== pageId()) { location.href = "https://detail.tmall.com/item.htm?id=" + job.todo[0][0]; return; }
    const opts = await until(options, 15000); let misses = 0;
    if (!opts) return pause("页面读取失败", true);
    while (job.todo.length) {
      const [id, sku] = job.todo[0];
      if (id !== pageId()) { show(`下一地区\n${state()}`); await sleep(WAIT); if (stop) return pause("已暂停"); location.href = "https://detail.tmall.com/item.htm?id=" + id; return; }
      if (stop) return pause("已暂停");
      if (blocked()) return pause("淘宝需要验证");
      const o = opts.get(sku);
      show(`加购中 ${state()}\n${o ? o.name : ""}`, [["暂停", () => { stop = true; }]]);
      const why = o ? await add(o) : "已下架";
      log(id, sku, o ? o.name : "", why || "ok");
      if (why === "B") return pause("淘宝需要验证");
      if (why && ++misses >= 3) return pause(`连续失败：${why}`, true);
      if (!why) { job.ok++; misses = 0; } else job.bad.push([sku, o ? o.name : sku, why]);
      job.todo.shift(); store(job);
      await sleep(WAIT);
    }
    await closeDone(); finish();
  }
  const go = () => run().catch(e => { log("crash", String(e && e.stack || e).slice(0, 600)); pause("脚本出错", true); });
  if (job.running) go();
  else show(`加购 ${job.total - job.ok - job.bad.length} 个`, [["开始", go], ["取消", () => { store(null); box.remove(); }]]);
})();
