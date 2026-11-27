// Scene-jobs smoke test: the dashboard loop end to end, on throwaway state only.
//   node --experimental-strip-types --import ./scripts/register-ts-transpile-loader.mjs --test scripts/scene-jobs-test.mjs
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const dir = mkdtempSync(join(tmpdir(), "scene-jobs-"));
process.env.MKBOARD_DATA_DIR = dir;
process.env.SCENE_JOBS_FILE = join(dir, "scene-jobs.json");
process.env.SCENE_GPU_PROBES = "127.0.0.1:9"; // nothing listens here: the GPU probe must FAIL cleanly

const jobs = await import("./scene-jobs.mjs");
const { rowToScene } = await import("../src/scene-schema.ts");

test("addJob validates the category and the topic", () => {
  assert.throws(() => jobs.addJob("x", "astrology"), /unknown category/);
  assert.throws(() => jobs.addJob("   ", "listening"), /topic is required/);
  assert.equal(jobs.addJob("Speaking: fluency", "speaking").state, "queued");
});

test("a queued job runs end to end: skeleton, gpu probe (cleanly offline), storyboard rows, validation", async () => {
  const job = await jobs.runJob((await jobs.readJobs()).jobs[0].id);
  assert.equal(job.state, "done");
  assert.match(job.gpu, /none — CPU path/);
  const byName = Object.fromEntries(job.steps.map((s) => [s.name, s]));
  assert.equal(byName.plan.state, "done");
  assert.match(byName.plan.detail, /5 scenes drafted/);
  assert.equal(byName.gpu.state, "skipped"); // probed, nothing reachable, job continues on the CPU path
  assert.equal(byName.storyboard.state, "done");
  assert.equal(byName.validate.state, "done");

  const store = new (await import("../src/main/database.ts")).MkboardStore(
    join(dir, "mkboard.sqlite"),
    join(dir, "projects")
  );
  const project = store.listProjects().find((p) => p.name === `Job · Speaking: fluency`);
  const rows = store.listRows(project.id);
  assert.equal(rows.length, 5);
  for (const row of rows) {
    const scene = rowToScene(row);
    assert.ok(scene.ok, row.scene + ": " + (scene.ok ? "" : scene.reason));
    assert.equal(scene.scene.category, "speaking");
  }
  const kinds = rows.map((r) => r.customValues?.["custom-4"]);
  assert.deepEqual(kinds, ["steps", "tiles", "slots", "steps", "reveal"]); // speaking's taste preferences
  assert.equal(rows[0].customValues?.["custom-7"], "hook"); // the beat column is on the shot card
});

test("a failing step lands on the job as an error the dashboard can show", async () => {
  const job = jobs.addJob("Broken topic", "grammar");
  // Feed an invalid scene through the pipeline's own seam: region 'middle' is
  // deliberately forbidden (the lyric engine owns that band).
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
  assert.equal(run.steps.find((s) => s.name === "validate").state, "error");
  assert.equal(run.steps.find((s) => s.name === "validate").detail, run.error);
});
