// ── Scene jobs: the dashboard's input → generation → progress → error loop ────
// Ted picks a topic and a category inside MkBoard; this service does the rest and
// records every step on the job, so the Jobs screen shows progress and errors live.
// State lives in one JSON file under the app's data dir, which is also what the
// Tailscale mirror page reads: one store, one truth.
import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import type { SceneJob, SceneJobCategory, SceneJobGpu, SceneJobStepName, UpdateShotInput } from "../shared";
import type { MkboardStore } from "./database";
import { rowToScene, sceneToRow, validateScene, type CanvasScene } from "../scene-schema";

export const SCENE_JOB_CATEGORIES: SceneJobCategory[] = [
  "grammar",
  "listening",
  "pronunciation",
  "reading",
  "speaking",
  "vocabulary",
  "writing_task1",
  "writing_task2"
];

export const SCENE_JOB_STEPS: SceneJobStepName[] = ["plan", "gpu", "storyboard", "validate"];

// Taste-file preferences, per category: which illustration kind carries which beat.
const KIND_PREFERENCES: Record<SceneJobCategory, Record<string, string>> = {
  listening: { hook: "waveform", claim: "tiles", example: "slots", rule: "steps", refrain: "waveform" },
  reading: { hook: "reveal", claim: "slots", example: "tiles", rule: "steps", refrain: "reveal" },
  speaking: { hook: "steps", claim: "tiles", example: "slots", rule: "steps", refrain: "reveal" },
  vocabulary: { hook: "reveal", claim: "tiles", example: "slots", rule: "strike", refrain: "reveal" },
  grammar: { hook: "reveal", claim: "strike", example: "slots", rule: "steps", refrain: "reveal" },
  pronunciation: { hook: "waveform", claim: "tiles", example: "slots", rule: "waveform", refrain: "reveal" },
  writing_task1: { hook: "bars", claim: "tiles", example: "slots", rule: "steps", refrain: "reveal" },
  writing_task2: { hook: "reveal", claim: "steps", example: "slots", rule: "steps", refrain: "reveal" }
};

const BEATS: Array<{ role: string; seconds: number }> = [
  { role: "hook", seconds: 4.1 },
  { role: "claim", seconds: 5.5 },
  { role: "example", seconds: 5.5 },
  { role: "rule", seconds: 4.7 },
  { role: "refrain", seconds: 2.2 }
];

const DEFAULT_GPU_PROBES = ["192.168.2.10:9092", "192.168.2.99:8191", "192.168.2.4:2222"];

export function slugifySceneId(text: string, max = 24): string {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, max) || "topic";
}

/** One topic → one skeleton scene set in the category's canvas language. */
export function draftScenes(topic: string, category: SceneJobCategory): CanvasScene[] {
  const base = slugifySceneId(topic);
  const prefs = KIND_PREFERENCES[category] ?? KIND_PREFERENCES.listening;
  return BEATS.map((beat, index) => ({
    scene_version: 1 as const,
    id: index === 0 ? base : `${base}-${beat.role}`,
    category,
    style: category,
    duration: beat.seconds,
    beat: { role: beat.role as CanvasScene["beat"] extends { role?: infer R } ? R : never },
    illustration: {
      kind: (prefs[beat.role] ?? "tiles") as CanvasScene["illustration"]["kind"],
      region: (beat.role === "refrain" ? "lower" : "top") as CanvasScene["illustration"]["region"],
      params: {}
    },
    lyrics: { source: "plan" as const, block: "plain" as const },
    audio: { source: "plan" as const, bed: true },
    note: `skeleton for “${topic}” — the taste model fills the content, the plan fills the words`
  })) as CanvasScene[];
}

function tcpReachable(host: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

export async function probeSceneGpu(probes: string[] = DEFAULT_GPU_PROBES): Promise<SceneJobGpu | null> {
  try {
    const out = execFileSync("nvidia-smi", ["--query-gpu=name", "--format=csv,noheader"], { timeout: 4000 })
      .toString()
      .trim();
    if (out) return { host: "local", name: out.split("\n")[0] };
  } catch {
    // no local NVIDIA tool — fall through to the network probes
  }
  for (const probe of probes) {
    const [host, port] = probe.split(":");
    if (await tcpReachable(host, Number(port), 2000)) return { host, name: `reachable ${probe}` };
  }
  return null;
}

type JobsFile = { version: 1; jobs: SceneJob[] };

/**
 * The job service. Everything the Jobs screen shows is read from here; every
 * mutation is persisted before it is announced, so the file the Tailscale page
 * mirrors can never be ahead of or behind the app.
 */
export class SceneJobsService {
  private filePath: string;
  private jobs: SceneJob[] = [];
  private listener: ((jobs: SceneJob[]) => void) | null = null;
  private workerTimer: NodeJS.Timeout | null = null;
  private running = false;
  // The GPU probe costs seconds of TCP timeouts when a host is off, so it is cached and
  // never blocks the job list: the screen paints instantly and the badge fills in after.
  private gpuCache: { value: SceneJobGpu | null; at: number } | null = null;
  private gpuProbe: Promise<SceneJobGpu | null> | null = null;

  constructor(
    private dataDir: string,
    private getStore: () => MkboardStore,
    private gpuProbes: string[] = DEFAULT_GPU_PROBES
  ) {
    this.filePath = join(dataDir, "scene-jobs.json");
    this.load();
  }

  getJobsFilePath(): string {
    return this.filePath;
  }

  onChange(listener: (jobs: SceneJob[]) => void): void {
    this.listener = listener;
  }

  list(): SceneJob[] {
    return this.jobs;
  }

  /** Instant read: the last probe result, refreshed in the background when stale. */
  cachedGpu(maxAgeMs = 30000): SceneJobGpu | null {
    if (!this.gpuCache || Date.now() - this.gpuCache.at > maxAgeMs) void this.probeGpuNow();
    return this.gpuCache?.value ?? null;
  }

  /** One probe in flight at a time; concurrent callers share the result. */
  probeGpuNow(): Promise<SceneJobGpu | null> {
    if (!this.gpuProbe) {
      this.gpuProbe = probeSceneGpu(this.gpuProbes)
        .then((value) => {
          this.gpuCache = { value, at: Date.now() };
          return value;
        })
        .finally(() => {
          this.gpuProbe = null;
        });
    }
    return this.gpuProbe;
  }

  addJob(topic: string, category: SceneJobCategory): SceneJob {
    if (!SCENE_JOB_CATEGORIES.includes(category)) {
      throw new Error(`unknown category "${category}" — choose one of ${SCENE_JOB_CATEGORIES.join(", ")}`);
    }
    if (!topic || !topic.trim()) throw new Error("topic is required");
    const now = new Date().toISOString();
    const job: SceneJob = {
      id: randomUUID().slice(0, 8),
      topic: topic.trim(),
      category,
      state: "queued",
      gpu: null,
      projectId: null,
      error: null,
      createdAt: now,
      updatedAt: now,
      steps: SCENE_JOB_STEPS.map((name) => ({ name, state: "pending" as const, detail: "" }))
    };
    this.jobs.unshift(job);
    this.persist();
    return job;
  }

  async runJob(jobId: string, overrides: { scenes?: CanvasScene[] } = {}): Promise<SceneJob> {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) throw new Error(`no job ${jobId}`);
    if (job.state === "running") throw new Error(`job ${jobId} is already running`);

    job.state = "running";
    job.error = null;
    for (const step of job.steps) {
      step.state = "pending";
      step.detail = "";
    }
    this.persist();

    try {
      this.setStep(job, "plan", "running", "drafting the scene skeleton");
      const scenes = overrides.scenes ?? draftScenes(job.topic, job.category);
      this.setStep(job, "plan", "done", `${scenes.length} scenes drafted (${scenes.map((s) => s.illustration.kind).join(", ")})`);

      this.setStep(job, "gpu", "running", "probing NVIDIA hosts");
      const gpu = await this.probeGpuNow();
      job.gpu = gpu;
      this.setStep(job, "gpu", gpu ? "done" : "skipped", gpu ? `${gpu.host} — ${gpu.name}` : "none reachable — CPU path");

      this.setStep(job, "storyboard", "running", "creating the project and its shot cards");
      const store = this.getStore();
      let name = `Job · ${job.topic}`;
      if (store.listProjects().some((p) => p.name === name)) name = `${name} · ${job.id}`;
      const detail = await store.createProject({
        name,
        icon: "🎬",
        templateId: `template-ielts-${job.category}`,
        tasteId: "",
        interfaceLanguage: "en"
      });
      const projectId = detail.project.id;
      store.createShots(projectId, scenes.length);
      const rows = store.getProject(projectId, "en").rows;
      for (const [index, scene] of scenes.entries()) {
        const fields = sceneToRow(scene);
        for (const [key, value] of Object.entries(fields.customValues ?? {})) {
          store.updateShot(projectId, { id: rows[index].id, field: key as UpdateShotInput["field"], value });
        }
        store.updateShot(projectId, { id: rows[index].id, field: "scene", value: fields.scene });
        store.updateShot(projectId, { id: rows[index].id, field: "duration", value: fields.duration });
        store.updateShot(projectId, { id: rows[index].id, field: "content", value: fields.content });
        store.updateShot(projectId, { id: rows[index].id, field: "note", value: fields.note });
      }
      job.projectId = projectId;
      this.setStep(job, "storyboard", "done", `${scenes.length} shot cards in “${name}”`);

      this.setStep(job, "validate", "running", "reading every row back through the scene schema");
      const rebuilt = store.getProject(projectId, "en").rows.map((row) => rowToScene(row));
      const unreadable = rebuilt.filter((r) => !r.ok);
      if (unreadable.length) {
        throw new Error(`rows failed to read back: ${unreadable.map((r) => (r.ok ? "" : r.reason)).join("; ")}`);
      }
      const problems = rebuilt.flatMap((r) => (r.ok ? validateScene(r.scene) : []));
      if (problems.length) throw new Error(`schema violations: ${problems.join("; ")}`);
      this.setStep(job, "validate", "done", `${rebuilt.length} scenes valid against scene.schema.json`);

      job.state = "done";
      this.persist();
      return job;
    } catch (error) {
      const failedStep = job.steps.find((s) => s.state === "running")?.name ?? "validate";
      job.state = "error";
      job.error = String((error as Error)?.message ?? error);
      this.setStep(job, failedStep, "error", job.error);
      return job;
    }
  }

  async runNextQueued(): Promise<SceneJob | null> {
    if (this.running) return null;
    const next = this.jobs.find((j) => j.state === "queued");
    if (!next) return null;
    this.running = true;
    try {
      return await this.runJob(next.id);
    } finally {
      this.running = false;
    }
  }

  /** Poll for queued jobs. The screen never has to trigger a run itself. */
  startWorker(intervalMs = 3000): void {
    if (this.workerTimer) return;
    this.workerTimer = setInterval(() => {
      void this.runNextQueued().catch(() => {
        /* a failed job is recorded on the job itself; keep the worker alive */
      });
    }, intervalMs);
  }

  stopWorker(): void {
    if (!this.workerTimer) return;
    clearInterval(this.workerTimer);
    this.workerTimer = null;
  }

  private setStep(job: SceneJob, name: SceneJobStepName, state: SceneJob["steps"][number]["state"], detail: string): void {
    const step = job.steps.find((s) => s.name === name);
    if (!step) return;
    step.state = state;
    step.detail = detail;
    job.updatedAt = new Date().toISOString();
    this.persist();
  }

  private load(): void {
    if (!existsSync(this.filePath)) {
      this.jobs = [];
      return;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as JobsFile;
      this.jobs = Array.isArray(parsed.jobs) ? parsed.jobs : [];
    } catch {
      // A corrupt file must not take the app down: start clean, keep the bad file for inspection.
      this.jobs = [];
    }
  }

  private persist(): void {
    mkdirSync(dirname(this.filePath), { recursive: true });
    writeFileSync(this.filePath, JSON.stringify({ version: 1, jobs: this.jobs }, null, 1) + "\n");
    this.listener?.(this.jobs);
  }
}
