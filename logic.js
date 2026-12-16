// Rules and codes only, no page. Tested by tools/test_logic.js.
const GROUP_OF = new Map(), NAME_OF = new Map();
for (const g of GROUPS) for (const [sku, name] of g.items) { GROUP_OF.set(sku, g); NAME_OF.set(sku, name); }

const pack = set => [...set].map(s => Number(s).toString(36)).join(",");
/** Unknown magnets are dropped, so an old or mistyped code can't put junk in the list. */
const unpack = t => new Set((t || "").split(",").filter(Boolean).map(x => String(parseInt(x, 36))).filter(s => GROUP_OF.has(s)));

/** Backup code: everything. Cart code (made by the Taobao script): only what's in the cart. */
const makeBackup = s => ["PKM1", pack(s.want), pack(s.own), pack(s.cart)].join("|");
function readCode(text) {
  const t = (text || "").replace(/\s+/g, "");
  const p = t.split("|");
  if (p[0] === "PKM1" && p.length === 4) return { kind: "backup", want: unpack(p[1]), own: unpack(p[2]), cart: unpack(p[3]) };
  if (p[0] === "PKC1" && p.length === 2) return { kind: "cart", cart: unpack(p[1]) };
  return null;
}

const countIn = (g, set) => g.items.reduce((n, [sku]) => n + set.has(sku), 0);
/** How many over the shop's limit for that listing (30 for most regions). */
const overBy = (g, s) => Math.max(0, countIn(g, s.want) - g.limit);
const cost = s => GROUPS.reduce((n, g) => n + countIn(g, s.want) * g.price, 0);
/** Wanted and not in the cart yet. */
const toAdd = (g, s) => g.items.map(i => i[0]).filter(k => s.want.has(k) && !s.cart.has(k));
/** In the cart but no longer wanted. */
const extras = s => [...s.cart].filter(k => !s.want.has(k));

/** The link that hands the list to the Taobao script: first listing's page, whole list after the #. */
function orderLink(groups, s) {
  const jobs = groups.map(g => [g.id, toAdd(g, s)]).filter(j => j[1].length);
  if (!jobs.length) return null;
  return `https://detail.tmall.com/item.htm?id=${jobs[0][0]}#magnets=` + jobs.map(([id, k]) => id + ":" + pack(k)).join(";");
}

/** Every word must match the name, English, pinyin, initials or the start of the number. */
function matches([, name, key], q) {
  const parts = key.split(" "), hay = name.toLowerCase() + " " + key;
  return q.toLowerCase().split(/\s+/).filter(Boolean).every(w => /^\d+$/.test(w) ? parts[parts.length - 1] === String(+w) : hay.includes(w));
}

if (typeof module !== "undefined") module.exports = { pack, unpack, makeBackup, readCode, overBy, cost, toAdd, extras, orderLink, matches, countIn, GROUP_OF, NAME_OF };
