// ── Scene jobs: the dashboard's input → generation → progress → error loop ────
// Ted picks a topic and a category; the system does the rest and reports every
// step. One JSON file holds all state, so the dashboard page, the CLI and tests
// read the same truth. GPU probing is dependency-free (TCP + nvidia-smi).
//
//   node --experimental-strip-types --import ./scripts/register-ts-transpile-loader.mjs \
//        scripts/scene-jobs.mjs serve 8081
//   ... add "Speaking: fluency" speaking
//   ... run <jobId>
//   ... gpu
//
// GPU hosts are probed in order; the first reachable one wins. Override with
// SCENE_GPU_PROBES="host:port,host:port". No reachable host + no local NVIDIA GPU
// is a VALID outcome: the job still finishes on the CPU path and the dashboard
// shows where it ran.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import net from "node:net";
import { execFileSync } from "node:child_process";
import { MkboardStore } from "../src/main/database.ts";
import { sceneToRow, rowToScene, validateScene, SCENE_COLUMN_IDS } from "../src/scene-schema.ts";

export const JOBS_FILE = process.env.SCENE_JOBS_FILE || "/home/teddie/research/mkboard-data/scene-jobs.json";
export const MKBOARD_DATA_DIR = process.env.MKBOARD_DATA_DIR || "/home/teddie/research/mkboard-data";
const GPU_PROBES = (process.env.SCENE_GPU_PROBES || "192.168.2.10:9092,192.168.2.99:8191,192.168.2.4:2222")
  .split(",").map((s) => s.trim()).filter(Boolean);

export const CATEGORIES = [
  "grammar", "listening", "pronunciation", "reading", "speaking", "vocabulary", "writing_task1", "writing_task2"
];

// Taste-file preferences, per category: which illustration kinds carry which beat.
const KIND_PREFERENCES = {
  listening: { hook: "waveform", claim: "tiles", example: "slots", rule: "steps", refrain: "waveform" },
  reading: { hook: "reveal", claim: "slots", example: "tiles", rule: "steps", refrain: "reveal" },
  speaking: { hook: "steps", claim: "tiles", example: "slots", rule: "steps", refrain: "reveal" },
  vocabulary: { hook: "reveal", claim: "tiles", example: "slots", rule: "strike", refrain: "reveal" },
  grammar: { hook: "reveal", claim: "strike", example: "slots", rule: "steps", refrain: "reveal" },
  pronunciation: { hook: "waveform", claim: "tiles", example: "slots", rule: "waveform", refrain: "reveal" },
  writing_task1: { hook: "bars", claim: "tiles", example: "slots", rule: "steps", refrain: "reveal" },
  writing_task2: { hook: "reveal", claim: "steps", example: "slots", rule: "steps", refrain: "reveal" }
};

const BEATS = [
  { role: "hook", seconds: 4.1 },
  { role: "claim", seconds: 5.5 },
  { role: "example", seconds: 5.5 },
  { role: "rule", seconds: 4.7 },
  { role: "refrain", seconds: 2.2 }
];

export function slugify(text, max = 24) {
  return (
    String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max) || "topic"
  );
}

export function readJobs() {
  if (!existsSync(JOBS_FILE)) return { jobs: [] };
  return JSON.parse(readFileSync(JOBS_FILE, "utf8"));
}

function writeJobs(data) {
  mkdirSync(dirname(JOBS_FILE), { recursive: true });
  writeFileSync(JOBS_FILE, JSON.stringify(data, null, 1) + "\n");
}

export function addJob(topic, category) {
  if (!CATEGORIES.includes(category)) throw new Error(`unknown category "${category}" — choose one of ${CATEGORIES.join(", ")}`);
  if (!topic || !topic.trim()) throw new Error("topic is required");
  const data = readJobs();
  const job = {
    id: randomUUID().slice(0, 8),
    topic: topic.trim(),
    category,
    state: "queued",
    gpu: null,
    projectId: null,
    error: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    steps: [
      { name: "plan", state: "pending", detail: "" },
      { name: "gpu", state: "pending", detail: "" },
      { name: "storyboard", state: "pending", detail: "" },
      { name: "validate", state: "pending", detail: "" }
    ]
  };
  data.jobs.unshift(job);
  writeJobs(data);
  return job;
}

function step(job, name, state, detail) {
  const s = job.steps.find((x) => x.name === name);
  s.state = state;
  s.detail = detail ?? "";
  job.updatedAt = new Date().toISOString();
}

/** One topic → one skeleton scene set in the category's canvas language. */
export function draftScenes(topic, category) {
  const base = slugify(topic);
  const prefs = KIND_PREFERENCES[category] ?? KIND_PREFERENCES.listening;
  return BEATS.map((beat, index) => {
    const id = index === 0 ? base : `${base}-${beat.role}`;
    return {
      scene_version: 1,
      id,
      category,
      style: category,
      duration: beat.seconds,
      beat: { role: beat.role },
      illustration: {
        kind: prefs[beat.role],
        region: beat.role === "refrain" ? "lower" : "top",
        params: {}
      },
      lyrics: { source: "plan", block: "plain" },
      audio: { source: "plan", bed: true },
      note: `skeleton for “${topic}” — the taste model fills the content, the plan fills the words`
    };
  });
}

export async function probeGpu() {
  const local = (() => {
    try {
      const out = execFileSync("nvidia-smi", ["--query-gpu=name", "--format=csv,noheader"], { timeout: 4000 }).toString().trim();
      return out ? { host: "local", name: out.split("\n")[0] } : null;
    } catch {
      return null;
    }
  })();
  if (local) return local;
  for (const probe of GPU_PROBES) {
    const [host, port] = probe.split(":");
    if (await tcpReachable(host, Number(port), 2000)) return { host, name: `reachable ${probe}` };
  }
  return null;
}

function tcpReachable(host, port, timeoutMs) {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

/**
 * Run a queued job end to end. Every step is recorded on the job itself, so the
 * dashboard shows progress and errors without asking anything else.
 * `overrides.scenes` replaces the drafted skeleton — the seam tests (and a later
 * taste-model step) use to feed their own scene lists through the same pipeline.
 */
export async function runJob(jobId, overrides = {}) {
  const data = readJobs();
  const job = data.jobs.find((j) => j.id === jobId);
  if (!job) throw new Error(`no job ${jobId}`);
  if (job.state === "running") throw new Error(`job ${jobId} is already running`);
  const fail = (stepName, error) => {
    job.state = "error";
    job.error = String(error.message ?? error);
    step(job, stepName, "error", job.error);
    writeJobs(data);
    return job;
  };

  job.state = "running";
  writeJobs(data);

  try {
    step(job, "plan", "running", "drafting the scene skeleton");
    writeJobs(data);
    const scenes = overrides.scenes ?? draftScenes(job.topic, job.category);
    step(job, "plan", "done", `${scenes.length} scenes drafted (${scenes.map((s) => s.illustration.kind).join(", ")})`);
    writeJobs(data);

    step(job, "gpu", "running", "probing NVIDIA hosts");
    writeJobs(data);
    const gpu = await probeGpu();
    job.gpu = gpu ? `${gpu.host} — ${gpu.name}` : "none — CPU path";
    step(job, "gpu", gpu ? "done" : "skipped", job.gpu);
    writeJobs(data);

    step(job, "storyboard", "running", "creating the project and its shot cards");
    writeJobs(data);
    const store = new MkboardStore(`${MKBOARD_DATA_DIR}/mkboard.sqlite`, `${MKBOARD_DATA_DIR}/projects`);
    let name = `Job · ${job.topic}`;
    if ((store.listProjects?.() ?? []).some((p) => p.name === name)) name = `${name} · ${job.id}`;
    const detail = await store.createProject({ name, icon: "🎬", templateId: `template-ielts-${job.category}`, tasteId: "", interfaceLanguage: "en" });
    const projectId = detail.project.id;
    store.createShots(projectId, scenes.length);
    const rows = store.listRows(projectId);
    for (const [index, scene] of scenes.entries()) {
      for (const [field, value] of Object.entries(sceneToRow(scene))) {
        if (field === "customValues") {
          for (const [key, v] of Object.entries(value)) store.updateShot(projectId, { id: rows[index].id, field: key, value: v });
        } else {
          store.updateShot(projectId, { id: rows[index].id, field, value });
        }
      }
    }
    job.projectId = projectId;
    step(job, "storyboard", "done", `${scenes.length} shot cards in “${name}”`);
    writeJobs(data);

    step(job, "validate", "running", "reading every row back through the scene schema");
    writeJobs(data);
    const rebuilt = store.listRows(projectId).map((row) => rowToScene(row));
    const bad = rebuilt.filter((r) => !r.ok);
    if (bad.length) throw new Error(`rows failed to read back: ${bad.map((r) => r.reason).join("; ")}`);
    const problems = rebuilt.flatMap((r) => validateScene(r.scene));
    if (problems.length) throw new Error(`schema violations: ${problems.join("; ")}`);
    step(job, "validate", "done", `${rebuilt.length} scenes valid against scene.schema.json`);
    job.state = "done";
    writeJobs(data);
    return job;
  } catch (error) {
    return fail(job.steps.find((s) => s.state === "running")?.name ?? "validate", error);
  }
}

export async function runNextQueued() {
  const next = readJobs().jobs.find((j) => j.state === "queued");
  return next ? runJob(next.id) : null;
}

// ── serve: the dashboard + its tiny API. Binds 0.0.0.0 so both the local link
// (127.0.0.1) and the Tailscale link (this machine's 100.x address) answer.
export async function serve(port = 8081) {
  const http = await import("node:http");
  const { readFileSync: rf } = await import("node:fs");
  const page = rf(join(import.meta.dirname, "jobs-dashboard.html"));

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    if (req.method === "GET" && url.pathname === "/") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(page);
      return;
    }
    if (req.method === "GET" && url.pathname === "/api/jobs") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ gpu: gpuLabel(await probeGpu()), jobs: readJobs().jobs.slice(0, 30) }));
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/jobs") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        try {
          const { topic, category } = JSON.parse(body || "{}");
          const job = addJob(topic, category);
          res.writeHead(200, { "content-type": "application/json" });
          res.end(JSON.stringify(job));
        } catch (error) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: String(error.message) }));
        }
      });
      return;
    }
    if (req.method === "GET" && url.pathname.startsWith("/api/project/")) {
      // The dashboard's link out: the job's storyboard rows, read back as scenes.
      const projectId = url.pathname.split("/").pop();
      const store = new MkboardStore(`${MKBOARD_DATA_DIR}/mkboard.sqlite`, `${MKBOARD_DATA_DIR}/projects`);
      const rows = store.listRows(projectId).map((row) => rowToScene(row));
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(
        `<!doctype html><meta charset="utf-8"><title>Job storyboard</title><body style="background:#0b0a09;color:#f3efe6;font:15px/1.5 system-ui;max-width:760px;margin:24px auto;padding:0 14px">` +
        `<h2 style="color:#d4af37">Storyboard rows (scene language)</h2>` +
        rows
          .map((r) =>
            r.ok
              ? `<div style="border:1px solid #2a2620;border-radius:12px;padding:10px 14px;margin-bottom:10px"><b>${r.scene.id}</b> · ${r.scene.illustration.kind} @ ${r.scene.illustration.region} · ${r.scene.duration}s${r.scene.beat?.role ? ` · ${r.scene.beat.role}` : ""}<div style="color:#9a9285;font-size:13px">${r.scene.note ?? ""}</div></div>`
              : `<div style="border:1px solid #5a2a26;border-radius:12px;padding:10px 14px;margin-bottom:10px;color:#f0b4ae">unreadable: ${r.reason}</div>`
          )
          .join("") +
        `</body>`
      );
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });

  server.listen(port, "0.0.0.0", async () => {
    console.log(`scene-jobs dashboard: http://127.0.0.1:${port} (local) · http://100.72.254.37:${port} (tailscale)`);
    const worker = setInterval(async () => {
      try {
        await runNextQueued();
      } catch {
        /* a failed job is recorded on the job itself; keep the worker alive */
      }
    }, 3000);
    const shutdown = () => {
      clearInterval(worker);
      server.close();
      process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  });
}

function gpuLabel(gpu) {
  return gpu ? `${gpu.host} — ${gpu.name}` : null;
}

// ── CLI
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("scene-jobs.mjs")) {
  const [cmd, ...args] = process.argv.slice(2);
  if (cmd === "serve") await serve(Number(args[0]) || 8081);
  else if (cmd === "add") console.log(JSON.stringify(addJob(args[0], args[1]), null, 1));
  else if (cmd === "run") console.log(JSON.stringify(await runJob(args[0]), null, 1));
  else if (cmd === "run-next") console.log(JSON.stringify(await runNextQueued(), null, 1));
  else if (cmd === "gpu") console.log(JSON.stringify(await probeGpu(), null, 1));
  else console.log("usage: scene-jobs.mjs serve [port] | add TOPIC CATEGORY | run JOBID | run-next | gpu");
}
