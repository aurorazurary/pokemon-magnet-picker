const $ = s => document.querySelector(s);
const KEY = "magnets-v1";
const state = { want: new Set(), own: new Set(), cart: new Set(), dropped: new Set() };
let tab = "pick", region = "all", mode = "have", query = "";

// ---- saving ----
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "{}");
    for (const k in state) state[k] = new Set((d[k] || []).filter(s => GROUP_OF.has(s)));
  } catch { toast("读取失败"); }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(state).map(([k, v]) => [k, [...v]])))); }
  catch { toast("保存失败"); }
}
addEventListener("storage", e => { if (e.key === KEY) { load(); render(); } });

// ---- small helpers ----
let toastT;
function toast(t) { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove("on"), 1800); }
const tile = ([sku, name], on, cart) =>
  `<button class="m" data-sku="${sku}" aria-pressed="${on}"><img loading="lazy" src="pic/${sku}.webp" alt=""><span>${name}</span>${cart ? '<i class="cart">购物车</i>' : ""}</button>`;

// ---- drawing ----
function counts() {
  $("#nWant").textContent = state.want.size || "";
  $("#nOwn").textContent = state.own.size || "";
  $("#nCost").textContent = state.want.size ? "¥" + cost(state).toLocaleString() : "";
  for (const b of document.querySelectorAll("#regions button")) {
    const g = GROUPS.find(g => g.id === b.dataset.id), i = b.querySelector("i");
    if (!g) { i.textContent = tab === "own" ? `${state.own.size}/${NAME_OF.size}` : state.want.size; continue; }
    if (tab === "own") { i.textContent = `${countIn(g, state.own)}/${g.items.length}`; i.className = ""; }
    else { i.textContent = `${countIn(g, state.want)}/${g.limit}`; i.className = overBy(g, state) ? "over" : ""; }
  }
}
function render() {
  document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab));
  $("#bar").hidden = tab === "list";
  if (tab === "list") return renderList(), counts();
  $("#modes").hidden = tab !== "own";
  document.querySelectorAll("#modes button").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === mode));
  $("#regions").innerHTML = [{ id: "all", name: "全部" }, ...GROUPS].map(g => `<button data-id="${g.id}" aria-pressed="${!query && g.id === region}">${g.name}<i></i></button>`).join("");
  const set = tab === "own" ? state.own : state.want;
  const show = i => tab === "own" && mode === "have" ? state.own.has(i[0]) : !state.own.has(i[0]);
  const html = GROUPS.filter(g => query || region === "all" || g.id === region)
    .map(g => [g, g.items.filter(i => show(i) && (!query || matches(i, query))).map(i => tile(i, set.has(i[0]), state.cart.has(i[0]))).join("")])
    .filter(x => x[1]).map(([g, b]) => `<h2>${g.name}</h2><div class="grid">${b}</div>`).join("");
  $("#main").className = "";
  $("#main").innerHTML = html || `<p class="none">${query ? "无匹配结果" : tab === "own" && mode === "have" ? "未添加" : "已全部拥有"}</p>`;
  counts();
}
function renderList() {
  const picked = GROUPS.filter(g => countIn(g, state.want)), over = picked.filter(g => overBy(g, state)), ex = extras(state);
  const left = picked.reduce((n, g) => n + toAdd(g, state).length, 0);
  let h = `<div class="row" id="acts"><button class="main" data-do="order" ${!left || over.length ? "disabled" : ""}>加入购物车${left ? " " + left : ""}</button>
    <button data-do="import">导入</button><button data-do="backup">备份</button><button data-do="script">脚本</button></div>`;
  if (over.length) h += `<p class="warn">${over.map(g => `${g.name}超出 ${overBy(g, state)} 个`).join("，")}</p>`;
  for (const g of picked) {
    const n = countIn(g, state.want);
    h += `<h2>${g.name}<i class="${overBy(g, state) ? "over" : ""}">${n}/${g.limit}</i><i>¥${n * g.price}</i></h2><div class="grid">` +
      g.items.filter(i => state.want.has(i[0])).map(i => tile(i, true, state.cart.has(i[0]))).join("") + "</div>";
  }
  if (ex.length) h += `<h2>购物车里多出的<i>${ex.length}</i></h2><div class="grid extra">` + ex.map(k => tile([k, NAME_OF.get(k)], true, true)).join("") + "</div>";
  if (!picked.length && !ex.length) h += `<p class="none">未选择</p>`;
  $("#main").className = "list";
  $("#main").innerHTML = h;
}

// ---- tapping ----
$(".tabs").onclick = e => { const b = e.target.closest("button"); if (b) { tab = b.dataset.tab; clearSearch(); render(); scrollTo(0, 0); } };
$("#regions").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  region = b.dataset.id; clearSearch();
  render();
};
$("#modes").onclick = e => { const b = e.target.closest("button"); if (b) { mode = b.dataset.mode; clearSearch(); render(); } };
$("#main").onclick = e => {
  const act = e.target.closest("[data-do]"); if (act) return actions[act.dataset.do]();
  const b = e.target.closest(".m"); if (!b) return;
  const k = b.dataset.sku, g = GROUP_OF.get(k);
  if (tab === "own") {
    if (state.own.delete(k)) { if (state.dropped.delete(k)) state.want.add(k); }
    else { state.own.add(k); if (state.want.delete(k)) state.dropped.add(k); }
    b.setAttribute("aria-pressed", state.own.has(k));
  } else {
    const on = !state.want.delete(k); if (on) state.want.add(k);
    b.setAttribute("aria-pressed", on);
    if (on && overBy(g, state)) toast(`${g.name}超出 ${overBy(g, state)} 个，限购 ${g.limit}`);
    if (tab === "list") {
      // The tapped picture stays (dimmed) so it can be tapped back; only the numbers around it change.
      save(); const y = scrollY, keep = new Set([...document.querySelectorAll('.grid:not(.extra) .m[aria-pressed=false]')].map(x => x.dataset.sku));
      const real = new Set(state.want); keep.forEach(x => state.want.add(x)); renderList(); state.want = real;
      keep.forEach(x => document.querySelector(`.grid:not(.extra) [data-sku="${x}"]`)?.setAttribute("aria-pressed", "false"));
      fixListNumbers(); scrollTo(0, y); return counts();
    }
  }
  save(); counts();
};
function fixListNumbers() {
  const over = GROUPS.filter(g => overBy(g, state)), left = GROUPS.reduce((n, g) => n + toAdd(g, state).length, 0);
  const b = $('[data-do="order"]'); b.disabled = !left || over.length > 0; b.textContent = "加入购物车" + (left ? " " + left : "");
  document.querySelector(".list .warn")?.remove();
  if (over.length) $("#acts").insertAdjacentHTML("afterend", `<p class="warn">${over.map(g => `${g.name}超出 ${overBy(g, state)} 个`).join("，")}</p>`);
  for (const h of document.querySelectorAll(".list h2")) {
    const g = GROUPS.find(g => h.firstChild.textContent === g.name), i = h.querySelectorAll("i"); if (!g) continue;
    const n = countIn(g, state.want); i[0].textContent = `${n}/${g.limit}`; i[0].className = overBy(g, state) ? "over" : ""; i[1].textContent = "¥" + n * g.price;
  }
}

// ---- search: tapping empties it, enter empties it and keeps the results ----
const clearSearch = () => { query = ""; $("#q").value = ""; };
$("#q").onfocus = () => { $("#q").value = ""; };
$("#q").oninput = e => { if (e.isComposing) return; query = $("#q").value.trim(); render(); };
$("#q").addEventListener("compositionend", () => { query = $("#q").value.trim(); render(); });
$("#q").onkeydown = e => { if (e.key === "Enter" && !e.isComposing) $("#q").value = ""; };

// ---- pop-ups ----
const dlg = $("#dlg");
dlg.onclick = e => { if (e.target === dlg || e.target.closest("[data-close]")) dlg.close(); };
function popup(html) { dlg.innerHTML = html; dlg.showModal(); }
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("已复制"); } catch { toast("复制失败，请手动复制"); }
}
// ---- automatic copies of the list, kept before anything big happens (last 10) ----
const copies = () => { try { return JSON.parse(localStorage.getItem(KEY + "-copies")) || []; } catch { return []; } };
function keepCopy(why) {
  const code = makeBackup(state), old = copies();
  if (!state.want.size && !state.own.size || old[0]?.code === code) return;
  localStorage.setItem(KEY + "-copies", JSON.stringify([{ at: Date.now(), why, code }, ...old].slice(0, 10)));
}
function replaceAll(c) { state.want = c.want; state.own = c.own; state.cart = c.cart; state.dropped = new Set(); save(); }

/** One picture of everything chosen, by region, named with the date and how many. */
async function savePicture() {
  const list = GROUPS.map(g => [g, g.items.filter(i => state.want.has(i[0]))]).filter(x => x[1].length);
  if (!list.length) return toast("未选择");
  const S = 120, N = 8, P = 16, H = 40, T = 24, cv = document.createElement("canvas"), x = cv.getContext("2d");
  cv.width = P * 2 + S * N; cv.height = 64 + P + list.reduce((h, [, l]) => h + H + Math.ceil(l.length / N) * (S + T), 0);
  x.fillStyle = "#fff"; x.fillRect(0, 0, cv.width, cv.height); x.fillStyle = "#dc0a2d"; x.fillRect(0, 0, cv.width, 52); x.fillStyle = "#212121"; x.fillRect(0, 52, cv.width, 4);
  const F = 'system-ui,"PingFang SC","Microsoft YaHei",sans-serif', day = new Date().toLocaleDateString("sv");
  x.fillStyle = "#fff"; x.font = "700 22px " + F; x.fillText(`冰箱贴 ${state.want.size} 个  ¥${cost(state)}  ${day}`, P, 34);
  let y = 64;
  for (const [g, l] of list) {
    x.fillStyle = "#212121"; x.textAlign = "left"; x.font = "700 18px " + F; x.fillText(`${g.name} ${l.length}/${g.limit}`, P, y + 26); y += H;
    const ims = await Promise.all(l.map(([k]) => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = `pic/${k}.webp`; })));
    x.textAlign = "center"; x.font = "12px " + F;
    l.forEach(([, n], i) => { const X = P + i % N * S, Y = y + Math.floor(i / N) * (S + T); if (ims[i]) x.drawImage(ims[i], X + 5, Y, S - 10, S - 10); x.fillText(n, X + S / 2, Y + S + 4, S - 6); });
    y += Math.ceil(l.length / N) * (S + T);
  }
  cv.toBlob(b => { const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `冰箱贴_${day}_${state.want.size}个.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, "image/jpeg", .88);
}

const actions = {
  order() { const url = orderLink(GROUPS, state); if (url) { keepCopy("加购前"); open(url, "_blank", "noopener"); } },
  backup() {
    popup(`<b>备份</b><textarea readonly></textarea><div class="row"><button id="cp" class="main">复制备份码</button><button id="pic">保存图片</button><button data-close>关闭</button></div><ul class="copies"></ul>`);
    dlg.querySelector("textarea").value = makeBackup(state);
    $("#cp").onclick = () => copy(makeBackup(state));
    $("#pic").onclick = savePicture;
    dlg.querySelector(".copies").innerHTML = copies().map((c, i) => `<li>${new Date(c.at).toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} ${c.why} ${readCode(c.code).want.size} 个<button data-i="${i}">恢复</button></li>`).join("");
    dlg.querySelector(".copies").onclick = e => {
      const b = e.target.closest("button"); if (!b || !confirm("恢复这份记录？")) return;
      const c = readCode(copies()[b.dataset.i].code); keepCopy("恢复前"); replaceAll(c); dlg.close(); render(); toast("已恢复");
    };
  },
  import() {
    popup(`<b>购物车码 / 备份码</b><textarea></textarea><div class="row"><button class="main" id="ok">导入</button><button data-close>关闭</button></div>`);
    $("#ok").onclick = () => {
      const c = readCode(dlg.querySelector("textarea").value);
      if (!c) return toast("代码错误");
      if (c.kind === "backup") {
        if ((state.want.size || state.own.size) && !confirm("替换现有记录？")) return;
        keepCopy("导入前"); replaceAll(c);
      } else { keepCopy("导入前"); c.cart.forEach(k => { if (!state.own.has(k)) state.want.add(k); }); state.cart = c.cart; save(); }
      dlg.close(); render(); toast(`已导入 ${c.kind === "cart" ? c.cart.size : c.want.size} 个`);
    };
  },
  script() {
    popup(`<b>淘宝脚本</b><div class="acts" style="flex-direction:column;margin-top:12px">
      <a href="https://www.tampermonkey.net/" target="_blank" rel="noopener">1. Tampermonkey</a>
      <a href="taobao-magnets.user.js" target="_blank">2. 安装脚本</a>
      <a href="https://cart.taobao.com/cart.htm" target="_blank" rel="noopener">3. 淘宝购物车</a>
      <button data-close>关闭</button></div>`);
  },
};

// ---- pinch (or ctrl + wheel) to change how many fit on a line ----
let cols = +localStorage.getItem("magnets-cols") || (innerWidth < 600 ? 4 : innerWidth < 1000 ? 6 : 9);
function setCols(n) {
  cols = Math.max(2, Math.min(innerWidth < 600 ? 8 : 14, n));
  document.documentElement.style.setProperty("--cols", cols);
  document.body.classList.toggle("small", innerWidth / cols < 62);
  localStorage.setItem("magnets-cols", cols);
}
let pinch = 0;
const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
$("#main").addEventListener("touchstart", e => { if (e.touches.length === 2) pinch = gap(e.touches); }, { passive: true });
$("#main").addEventListener("touchmove", e => {
  if (e.touches.length !== 2 || !pinch) return; e.preventDefault();
  const r = gap(e.touches) / pinch;
  if (r > 1.25) { setCols(cols - 1); pinch = gap(e.touches); } else if (r < .8) { setCols(cols + 1); pinch = gap(e.touches); }
}, { passive: false });
addEventListener("wheel", e => { if (e.ctrlKey) { e.preventDefault(); setCols(cols + Math.sign(e.deltaY)); } }, { passive: false });

load(); setCols(cols); render();
