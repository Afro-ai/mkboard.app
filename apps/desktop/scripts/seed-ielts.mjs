// Research scaffold: push our IELTS templates + skills into the store so the gallery can list them,
// then (stage 2) build one storyboard project whose shot cards carry the canvas scene schema.
import { MkboardStore } from "../src/main/database.ts";
import { IELTS_TEMPLATE_SEEDS, IELTS_SKILL_FAMILIES } from "../src/ielts-seeds.ts";
import { rowToScene, sceneToRow, validateScene, SCENE_COLUMN_IDS } from "../src/scene-schema.ts";
import { readFileSync } from "node:fs";

const dataDir = process.env.MKBOARD_DATA_DIR || "/home/teddie/research/mkboard-data";
const store = new MkboardStore(`${dataDir}/mkboard.sqlite`, `${dataDir}/projects`);

const skills = store.listSkills?.() ?? [];
const templates = store.listTemplates?.() ?? [];
console.log("before:", skills.length, "skills,", templates.length, "templates");

let made = 0;
for (const f of IELTS_SKILL_FAMILIES) {
  if (skills.some((s) => s.name === f.enName)) continue;
  store.createSkill({ name: f.enName, description: f.enDescription, content: f.enContent });
  made++;
}
// Templates live in the app's system seed (storyboard-presets.ts) and resolve at runtime with
// the canvas scene columns — no store copies. Earlier runs of this script created user-scope
// copies before that was true; those are ours, so clean them up.
const ieltsTemplateNames = new Set(IELTS_TEMPLATE_SEEDS.map((t) => t.enName));
let removed = 0;
for (const t of store.listTemplates?.() ?? []) {
  if (ieltsTemplateNames.has(t.name) && t.scope !== "system") {
    store.deleteTemplate(t.id);
    removed++;
  }
}
console.log("removed stale template copies:", removed);
console.log("created:", made);
console.log("after:", (store.listSkills?.() ?? []).length, "skills,", (store.listTemplates?.() ?? []).length, "templates");
for (const t of store.listTemplates?.() ?? []) console.log(" -", t.name);

// ── Stage 2: a sample storyboard whose rows speak the canvas scene schema ──────
// Real scenes from the pipeline checkout if it is here, otherwise a minimal fixture,
// so the check never depends on machine paths.
const SCENES_DIR = "/home/teddie/rescue-storage-20261121/content-pipeline/strategy/scenes";
let scenes = [];
try {
  const storyboard = JSON.parse(readFileSync(`${SCENES_DIR}/spelling-slip-storyboard.json`, "utf8"));
  const single = JSON.parse(readFileSync(`${SCENES_DIR}/listening-vowels.json`, "utf8"));
  scenes = [...storyboard, single];
} catch {
  scenes = [{
    scene_version: 1,
    id: "sample-tiles",
    category: "listening",
    style: "listening",
    duration: 4.1,
    illustration: { kind: "tiles", region: "top", params: { items: ["A", "E", "I", "O", "U"] } },
    note: "fixture scene (no pipeline checkout found)"
  }];
}

const SCENE_PROJECT = "IELTS · scene schema sample";
const existing = (store.listProjects?.() ?? []).find((p) => p.name === SCENE_PROJECT);
if (existing) {
  // An interrupted earlier run could leave the project without readable rows, and a project made
  // before the scene columns existed would carry stale columns; rebuild either case.
  const rows = store.listRows(existing.id);
  const detail = await store.getProject(existing.id, "en");
  const hasSceneColumns = detail.columns.some((c) => c.id === SCENE_COLUMN_IDS.kind);
  if (rows.some((row) => rowToScene(row).ok) && hasSceneColumns) {
    console.log("scene project:", SCENE_PROJECT, "already exists and reads back clean");
  } else {
    store.archiveProject(existing.id);
    store.deleteProject(existing.id);
    console.log("scene project:", SCENE_PROJECT, `rebuilding (${rows.some((row) => rowToScene(row).ok) ? "stale columns" : "broken or empty"})`);
  }
}
if (!(store.listProjects?.() ?? []).some((p) => p.name === SCENE_PROJECT)) {
  const detail = await store.createProject({
    name: SCENE_PROJECT,
    icon: "🎬",
    templateId: "template-ielts-listening",
    tasteId: "",
    interfaceLanguage: "en"
  });
  const projectId = detail.project.id;
  store.createShots(projectId, scenes.length);
  const rows = store.listRows(projectId);
  let filled = 0;
  for (const [index, scene] of scenes.entries()) {
    const problems = validateScene(scene);
    if (problems.length) throw new Error(`pipeline scene ${scene.id} invalid: ${problems.join("; ")}`);
    const row = rows[index];
    for (const [field, value] of Object.entries(sceneToRow(scene))) {
      if (field === "customValues") {
        for (const [key, v] of Object.entries(value)) store.updateShot(projectId, { id: row.id, field: key, value: v });
      } else {
        store.updateShot(projectId, { id: row.id, field, value });
      }
    }
    filled++;
  }
  // Read every row back through rowToScene and prove the round trip is clean.
  const rebuilt = store.listRows(projectId).map((row) => rowToScene(row));
  const ok = rebuilt.every((r) => r.ok);
  for (const [index, r] of rebuilt.entries()) {
    if (!r.ok) console.log("  row", index, "NOT readable:", r.reason);
  }
  console.log(`scene project: created ${SCENE_PROJECT} with ${filled} shots, round trip ${ok ? "OK" : "BROKEN"}`);
}
