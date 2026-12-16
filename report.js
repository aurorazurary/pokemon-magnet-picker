// Notices errors on this page and offers to send them. Nothing is sent unless 提交错误 is tapped.
const REPORT_URL = ""; // filled in once the report helper is online (server/README.md)
const errors = [];
function noticed(msg) {
  errors.push([new Date().toISOString().slice(0, 19), String(msg).slice(0, 600)]); errors.splice(0, errors.length - 30);
  document.getElementById("send").textContent = REPORT_URL ? "提交错误" : "复制错误"; document.getElementById("report").hidden = false;
}
addEventListener("error", e => { if (e.message) noticed(e.error?.stack || e.message); });
addEventListener("unhandledrejection", e => noticed(e.reason?.stack || e.reason));
document.getElementById("hide").onclick = () => { document.getElementById("report").hidden = true; };
document.getElementById("send").onclick = async e => {
  const b = e.target, body = JSON.stringify({ from: "picker", version: "1.0", why: errors.at(-1)?.[1].split("\n")[0] || "", browser: navigator.userAgent, page: location.pathname, log: errors });
  try {
    if (!REPORT_URL) { await navigator.clipboard.writeText(body); b.textContent = "已复制"; return; }
    const r = await fetch(REPORT_URL, { method: "POST", body }); if (!r.ok) throw 0; b.textContent = "已提交";
  } catch { b.textContent = "提交失败"; }
};
