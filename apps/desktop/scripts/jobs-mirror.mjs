// Read-only mirror of the app's scene jobs, for the phone (Tailscale) when MkBoard
// itself is not in front of you. MkBoard is the control surface; this page only
// WATCHES: same store, no writes, so it can never disagree with the app.
//
//   node --experimental-strip-types --import ./scripts/register-ts-transpile-loader.mjs \
//        scripts/jobs-mirror.mjs serve 8081
//   node ... scripts/jobs-mirror.mjs serve 8081 --dir ~/.config/MkBoard
//
// The jobs file lives in the app's data dir (app.getPath("userData") = ~/.config/MkBoard).
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import http from "node:http";

const args = process.argv.slice(2);
const cmd = args[0] ?? "serve";
const port = Number(args[1]) || 8081;
const dirIndex = args.indexOf("--dir");
const dataDir = dirIndex >= 0 ? args[dirIndex + 1] : process.env.MKBOARD_USER_DATA_DIR || `${process.env.HOME}/.config/MkBoard`;
const jobsFile = join(dataDir, "scene-jobs.json");

function readJobs() {
  if (!existsSync(jobsFile)) return { version: 1, jobs: [], missing: true };
  try {
    return JSON.parse(readFileSync(jobsFile, "utf8"));
  } catch {
    return { version: 1, jobs: [], corrupt: true };
  }
}

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="theme-color" content="#0b0a09">
<title>Jobs · mirror</title><style>
:root{--bg:#0b0a09;--panel:#14120f;--line:#2a2620;--text:#f3efe6;--dim:#9a9285;--gold:#d4af37;--red:#e5594f;--green:#6fcf97;--blue:#8ab4ff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:16px/1.5 Inter,system-ui,sans-serif}
header{display:flex;gap:10px;align-items:center;padding:14px 18px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--bg)}
h1{font-size:13px;letter-spacing:.16em;text-transform:uppercase;margin:0;color:var(--gold);white-space:nowrap}
.sp{flex:1}.tag{font-size:11.5px;color:var(--dim);border:1px solid var(--line);border-radius:99px;padding:3px 9px}
main{max-width:820px;margin:0 auto;padding:16px 14px 50px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:13px;margin-bottom:11px}
.card.error{border-color:#5a2a26}
.top{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.top b{font-size:16px}
.pill{font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;padding:3px 9px;border-radius:99px;border:1px solid var(--line);color:var(--dim)}
.pill.queued{color:var(--gold);border-color:#5a4a1c}.pill.running{color:var(--blue);border-color:#2c4670}
.pill.done{color:var(--green);border-color:#2e5a40}.pill.error{color:var(--red);border-color:#5a2a26}
.steps{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:11px}
@media(max-width:560px){.steps{grid-template-columns:1fr 1fr}}
.step{border:1px solid var(--line);border-radius:10px;padding:7px 9px;font-size:13px}
.dot{display:inline-block;width:8px;height:8px;border-radius:99px;background:var(--dim);margin-right:6px}
.step.done .dot{background:var(--green)}.step.running .dot{background:var(--blue)}
.step.error .dot{background:var(--red)}.step.skipped .dot{background:#7a6f3c}
small{display:block;color:var(--dim);font-size:11.5px;margin-top:2px;overflow-wrap:anywhere}
.gpu{display:inline-block;font-size:11.5px;border:1px solid #2e5a40;color:var(--green);border-radius:99px;padding:2px 9px;margin-top:9px}
.err{margin-top:9px;background:#1a0f0e;border:1px solid #5a2a26;border-radius:10px;padding:9px 11px;color:#f0b4ae;font:12.5px/1.5 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}
.note{margin-top:14px;color:var(--dim);font-size:12.5px;text-align:center}
.empty{color:var(--dim);text-align:center;padding:44px 0}
</style></head><body>
<header><h1>Jobs</h1><span class="sp"></span><span class="tag" id="src">mirror</span></header>
<main><div id="list"></div><p class="note">Read-only mirror of MkBoard. Start and retry jobs in the app.</p></main>
<script>
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function render(d){
  const badge=document.getElementById("src");
  badge.textContent=d.missing?"app has no jobs yet":d.corrupt?"store unreadable":"live mirror";
  const list=document.getElementById("list");
  if(!d.jobs.length){list.innerHTML='<div class="empty">No jobs yet. Start one in MkBoard.</div>';return;}
  list.innerHTML=d.jobs.map(j=>\`<div class="card \${j.state}">
    <div class="top"><b>\${esc(j.topic)}</b><span class="pill \${j.state}">\${j.state}</span><span style="color:var(--dim);font-size:12.5px">\${esc(j.category)}</span></div>
    <div class="steps">\${j.steps.map(s=>\`<div class="step \${s.state}"><span class="dot"></span>\${esc(s.name)}<small>\${esc(s.detail||s.state)}</small></div>\`).join("")}</div>
    \${j.gpu?\`<span class="gpu">GPU · \${esc(j.gpu.name)}</span>\`:""}
    \${j.error?\`<div class="err">⚠ \${esc(j.error)}</div>\`:""}
  </div>\`).join("");
}
async function tick(){try{const r=await fetch("/api/jobs");render(await r.json());}catch(e){document.getElementById("src").textContent="mirror offline";}}
tick();setInterval(tick,2500);
</script></body></html>`;

if (cmd === "serve") {
  const server = http.createServer((req, res) => {
    if (req.url === "/api/jobs") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(readJobs()));
      return;
    }
    if (req.url === "/" || req.url.startsWith("/?")) {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(PAGE);
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });
  server.listen(port, "0.0.0.0", () => {
    console.log(`jobs mirror: http://127.0.0.1:${port} (local) · tailscale IP on the same port · reading ${jobsFile}`);
  });
} else {
  console.log(JSON.stringify(readJobs(), null, 1));
}
