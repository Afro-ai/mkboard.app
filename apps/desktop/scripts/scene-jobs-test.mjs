// Scene jobs service: the in-app control loop, on throwaway state only.
//   pnpm run test:scene-jobs
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { MkboardStore } from "../src/main/database.ts";
import { SceneJobsService, draftScenes, probeSceneGpu, SCENE_JOB_CATEGORIES } from "../src/main/scene-jobs.ts";
import { rowToScene, validateScene } from "../src/scene-schema.ts";

const dir = mkdtempSync(join(tmpdir(), "scene-jobs-"));
const store = new MkboardStore(join(dir, "mkboard.sqlite"), join(dir, "projects"));
// Nothing listens on port 9: the probe must FAIL cleanly and report the CPU path.
const jobs = new SceneJobsService(dir, () => store, ["127.0.0.1:9"]);

test("job input is validated, and every category can be drafted", () => {
  assert.throws(() => jobs.addJob("x", "astrology"), /unknown category/);
  assert.throws(() => jobs.addJob("   ", "listening"), /topic is required/);
  for (const category of SCENE_JOB_CATEGORIES) {
    const scenes = draftScenes("Fluency over vocabulary", category);
    assert.equal(scenes.length, 5, category);
    for (const scene of scenes) assert.deepEqual(validateScene(scene), [], `${category}/${scene.id}`);
  }
  assert.equal(jobs.addJob("Speaking: fluency", "speaking").state, "queued");
});

test("a queued job runs end to end and every step is reported", async () => {
  const queued = jobs.list().find((j) => j.state === "queued");
  const job = await jobs.runJob(queued.id);
  assert.equal(job.state, "done", job.error ?? "");
  const steps = Object.fromEntries(job.steps.map((s) => [s.name, s]));
  assert.equal(steps.plan.state, "done");
  assert.match(steps.plan.detail, /5 scenes drafted/);
  assert.equal(steps.gpu.state, "skipped"); // probed, nothing reachable: the job still finishes
  assert.match(steps.gpu.detail, /CPU path/);
  assert.equal(job.gpu, null);
  assert.equal(steps.storyboard.state, "done");
  assert.equal(steps.validate.state, "done");
  assert.match(steps.validate.detail, /valid against scene\.schema\.json/);

  const project = store.listProjects().find((p) => p.name === `Job · Speaking: fluency`);
  const rows = store.getProject(project.id, "en").rows;
  assert.equal(rows.length, 5);
  for (const row of rows) {
    const scene = rowToScene(row);
    assert.ok(scene.ok, row.scene + ": " + (scene.ok ? "" : scene.reason));
    assert.equal(scene.scene.category, "speaking");
  }
  assert.deepEqual(
    rows.map((r) => r.customValues?.["custom-4"]),
    ["steps", "tiles", "slots", "steps", "reveal"] // speaking's taste preferences
  );
  assert.equal(rows[0].customValues?.["custom-7"], "hook");
  assert.equal(rows[0].duration, "4.1");
});

test("a failing step lands on the job as an error the screen can show", async () => {
  const job = jobs.addJob("Broken topic", "grammar");
  // Region 'middle' is deliberately forbidden: the lyric engine owns that band.
  const run = await jobs.runJob(job.id, {
    scenes: [
      {
        scene_version: 1,
        id: "broken",
        category: "grammar",
        style: "grammar",
        duration: 3,
        illustration: { kind: "tiles", region: "middle", params: {} }
      }
    ]
  });
  assert.equal(run.state, "error");
  assert.match(run.error, /region/);
  const failed = run.steps.find((s) => s.state === "error");
  assert.equal(failed.name, "validate");
  assert.equal(failed.detail, run.error);
});

test("the worker picks up queued jobs by itself, and state survives a restart", async () => {
  jobs.addJob("Listening: spelling slip", "listening");
  const ran = await jobs.runNextQueued();
  assert.equal(ran.state, "done", ran.error ?? "");
  // The next tick finds nothing left to do.
  assert.equal(await jobs.runNextQueued(), null);

  // A second service over the same data dir (an app restart) sees the same jobs.
  const reopened = new SceneJobsService(dir, () => store, ["127.0.0.1:9"]);
  assert.equal(reopened.list().length, 3);
  assert.ok(reopened.list().some((j) => j.topic === "Listening: spelling slip" && j.state === "done"));
});

test("the GPU probe reports the truth and never throws", async () => {
  assert.equal(await probeSceneGpu(["127.0.0.1:9"]), null);
  // A live TCP listener is the other half of the probe: the mirror of what Attela answers on 2222.
  const net = await import("node:net");
  const server = net.createServer(() => {});
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const found = await probeSceneGpu([`127.0.0.1:${port}`]);
  assert.equal(found.host, "127.0.0.1");
  assert.match(found.name, /reachable 127\.0\.0\.1:/);
  server.close();
});
