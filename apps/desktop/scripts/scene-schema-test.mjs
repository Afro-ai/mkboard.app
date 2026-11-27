// Round-trip the canvas scene schema through MkBoard's storyboard rows:
//   node --experimental-strip-types --import ./scripts/register-ts-transpile-loader.mjs --test scripts/scene-schema-test.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  SCENE_SCHEMA_KEY,
  SCENE_COLUMN_IDS,
  formatSceneBeat,
  formatSceneContent,
  rowToScene,
  sceneToRow,
  validateScene
} from "../src/scene-schema.ts";

// Two real scenes from the channel pipeline: one full storyboard (listening) and one single scene.
const PIPELINE_SCENES_DIR = "/home/teddie/rescue-storage-20261121/content-pipeline/strategy/scenes";

function loadPipelineScenes() {
  try {
    const storyboard = JSON.parse(readFileSync(`${PIPELINE_SCENES_DIR}/spelling-slip-storyboard.json`, "utf8"));
    const single = JSON.parse(readFileSync(`${PIPELINE_SCENES_DIR}/listening-vowels.json`, "utf8"));
    return [...storyboard, single];
  } catch {
    return [];
  }
}

function makeRow(index, fields) {
  return { id: `row-${index}`, shot: String(index), ...fields };
}

test("a scene fills every shot-card field the schema talks about", () => {
  const scene = {
    scene_version: 1,
    id: "vowels",
    category: "listening",
    style: "listening",
    duration: 9.22,
    beat: { start: 7.59, end: 16.81, line_index: 3, role: "claim" },
    illustration: {
      kind: "tiles",
      region: "top",
      params: { items: ["A", "E", "I", "O", "U"], cell: 130, caption: null },
      motion: { in: "scale", stagger: 0.18, ease: "out", hold: 0.4 }
    },
    lyrics: { source: "plan", block: "plain" },
    audio: { source: "plan", bed: true },
    note: "The vowels are what gets mis-heard.",
    generation: { by: "template" }
  };

  const fields = sceneToRow(scene);
  assert.equal(fields.scene, "vowels");
  assert.equal(fields.duration, "9.22");
  assert.equal(fields.content, "tiles @ top — A E I O U cell=130");
  assert.equal(fields.note, "The vowels are what gets mis-heard.");

  assert.deepEqual(
    [fields.customValues[SCENE_COLUMN_IDS.kind], fields.customValues[SCENE_COLUMN_IDS.region]],
    ["tiles", "top"]
  );
  assert.equal(fields.customValues[SCENE_COLUMN_IDS.motion], "scale · .18 · hold 0.4s");
  assert.equal(fields.customValues[SCENE_COLUMN_IDS.beat], "claim 7.59–16.81");
  assert.equal(fields.customValues[SCENE_COLUMN_IDS.source], "template");

  const canonical = JSON.parse(fields.customValues[SCENE_SCHEMA_KEY]);
  assert.deepEqual(canonical, scene);
});

test("the shot card round-trips back to the scene, with human edits preserved", () => {
  const scene = {
    scene_version: 1,
    id: "hook-wave",
    category: "listening",
    style: "listening",
    duration: 4.1,
    beat: { start: 0.8, end: 4.9, role: "hook" },
    illustration: {
      kind: "waveform",
      region: "top",
      params: { amplitude: 110, height: 240 },
      motion: { in: "draw", stagger: 0, ease: "inout" }
    },
    note: "Sound first: one wrong letter is a sound problem.",
    generation: { by: "agent", model: "taste/listening" }
  };

  const row = makeRow(1, sceneToRow(scene));
  const rebuilt = rowToScene(row);
  assert.ok(rebuilt.ok, JSON.stringify(rebuilt));

  // Ted edited the duration and the note in the grid: those win.
  row.duration = "3.2";
  row.note = "tightened for pace";
  const edited = rowToScene(row);
  assert.ok(edited.ok, JSON.stringify(edited));
  assert.equal(edited.scene.duration, 3.2);
  assert.equal(edited.scene.note, "tightened for pace");
  // The illustration stays canonical — the content cell is a projection.
  assert.equal(edited.scene.illustration.kind, "waveform");
  assert.deepEqual(edited.scene.illustration.params, { amplitude: 110, height: 240 });
});

test("a hand-built shot card reads back as a scene when Kind/Region were filled in", () => {
  const row = makeRow(2, {
    scene: "my-shot",
    duration: "2.5",
    content: "someone typed this by hand",
    note: "",
    customValues: { [SCENE_COLUMN_IDS.kind]: "bars", [SCENE_COLUMN_IDS.region]: "lower" }
  });
  const rebuilt = rowToScene(row);
  assert.ok(rebuilt.ok, JSON.stringify(rebuilt));
  assert.equal(rebuilt.scene.illustration.kind, "bars");
  assert.equal(rebuilt.scene.illustration.region, "lower");
  assert.equal(rebuilt.scene.duration, 2.5);
  assert.equal(validateScene(rebuilt.scene).length, 0);
});

test("rows that carry no scene language are refused with a reason, never guessed", () => {
  const row = makeRow(3, { scene: "x", duration: "3", content: "", note: "", customValues: {} });
  const rebuilt = rowToScene(row);
  assert.deepEqual(rebuilt, { ok: false, reason: "no canonical scene in customValues and no Kind/Region columns to rebuild from" });
});

test("validateScene rejects the moves the schema forbids", () => {
  assert.ok(validateScene(null).length > 0);
  const bad = {
    scene_version: 2,
    id: "Bad ID",
    category: "flying",
    style: "",
    duration: 30,
    illustration: { kind: "hologram", region: "middle" }
  };
  const problems = validateScene(bad);
  assert.ok(problems.some((p) => p.includes("scene_version")));
  assert.ok(problems.some((p) => p.includes("id")));
  assert.ok(problems.some((p) => p.includes("category")));
  assert.ok(problems.some((p) => p.includes("duration")));
  assert.ok(problems.some((p) => p.includes("illustration.kind")));
  assert.ok(problems.some((p) => p.includes("illustration.region")));

  // 'middle' is deliberately forbidden: that band belongs to the lyric engine.
  const middleBand = { ...bad, scene_version: 1, id: "mid", category: "reading", style: "reading", duration: 3, illustration: { kind: "tiles", region: "middle" } };
  assert.ok(validateScene(middleBand).some((p) => p.includes("region")));
});

test("formatSceneContent summarises the kinds the pipeline actually renders", () => {
  const base = { scene_version: 1, id: "x", category: "reading", style: "reading", duration: 3 };
  assert.equal(formatSceneContent({ ...base, illustration: { kind: "strike", region: "top", params: { wrong: "fewer", right: "less" } } }), "strike @ top — wrong=fewer right=less");
  assert.equal(formatSceneContent({ ...base, illustration: { kind: "ring", region: "top", params: { total: 40, parts: [20, 40, 60] } } }), "ring @ top — total=40 20 40 60");
  assert.equal(formatSceneContent({ ...base, illustration: { kind: "reveal", region: "lower", params: {} } }), "reveal @ lower");
});

test("formatSceneBeat covers every schema shape", () => {
  const base = { scene_version: 1, id: "x", category: "speaking", style: "speaking", duration: 3, illustration: { kind: "steps", region: "top" } };
  assert.equal(formatSceneBeat({ ...base, beat: { role: "hook", start: 0.8, end: 4.9 } }), "hook 0.8–4.9");
  assert.equal(formatSceneBeat({ ...base, beat: { line_index: 7 } }), "line 7");
  assert.equal(formatSceneBeat({ ...base, beat: {} }), "");
});

test("every scene file in the channel pipeline round-trips clean", () => {
  const scenes = loadPipelineScenes();
  if (scenes.length === 0) return; // pipeline checkout not present on this machine
  assert.ok(scenes.length >= 2, "expected the real storyboard plus the single scene");

  for (const scene of scenes) {
    assert.deepEqual(validateScene(scene), [], `pipeline scene ${scene.id} must already be valid`);
    const row = makeRow(scene.id, sceneToRow(scene));
    const rebuilt = rowToScene(row);
    assert.ok(rebuilt.ok, `${scene.id}: ${JSON.stringify(rebuilt)}`);
    // Copying the untouched row back must give the identical scene.
    assert.deepEqual(rebuilt.scene, scene);
  }
});
