// ── Canvas scene schema (scene.schema.json, "ted-talks-scene-v1") ─────────────
// The content pipeline describes every beat of a lesson as a scene: an
// illustration on the canvas plus where it sits in the voice. MkBoard's
// storyboard row is the shot card Ted reviews. This module is the bridge in
// both directions, so the channel's canvas language and MkBoard's shot cards
// stay the same story:
//
//   sceneToRow(scene)  -> fills the row's visible shot-card fields
//                         (scene, duration, content, note, custom columns) and
//                         keeps the canonical scene JSON in
//                         customValues[SCENE_SCHEMA_KEY]
//   rowToScene(row)    -> rebuilds the scene. Visible, human-edited fields
//                         (id, duration, note) win over the canonical copy so
//                         edits made in the grid survive the trip back.
//
// `content` is a projection of the illustration (formatSceneContent), not its
// storage: the canonical illustration lives in the customValues JSON, so a
// hand edit of the content cell can never destroy the scene's data.
// The contract file lives beside this module: src/scene.schema.json.
import type { StoryboardColumn, StoryboardRow } from "./shared";

export const SCENE_SCHEMA_VERSION = 1;
export const SCENE_SCHEMA_KEY = "scene_schema";

export const SCENE_CATEGORIES = [
  "reading",
  "listening",
  "writing_task1",
  "writing_task2",
  "speaking",
  "vocabulary",
  "grammar",
  "pronunciation"
] as const;

export const SCENE_ILLUSTRATION_KINDS = [
  "tiles",
  "slots",
  "steps",
  "waveform",
  "bars",
  "ring",
  "strike",
  "reveal"
] as const;

export const SCENE_REGIONS = ["top", "lower"] as const;
export const SCENE_MOTION_IN = ["rise", "scale", "draw", "fade", "none"] as const;
export const SCENE_MOTION_EASE = ["out", "inout", "in"] as const;
export const SCENE_ROLES = ["hook", "claim", "example", "rule", "refrain"] as const;
export const SCENE_GENERATION_BY = ["template", "agent", "hand"] as const;

export type SceneCategory = (typeof SCENE_CATEGORIES)[number];
export type SceneIllustrationKind = (typeof SCENE_ILLUSTRATION_KINDS)[number];
export type SceneRegion = (typeof SCENE_REGIONS)[number];
export type SceneRole = (typeof SCENE_ROLES)[number];
export type SceneGenerationBy = (typeof SCENE_GENERATION_BY)[number];

export type CanvasScene = {
  scene_version: typeof SCENE_SCHEMA_VERSION;
  id: string;
  category: SceneCategory;
  style: string;
  duration: number;
  beat?: {
    start?: number;
    end?: number;
    line_index?: number;
    role?: SceneRole;
  };
  illustration: {
    kind: SceneIllustrationKind;
    region: SceneRegion;
    params?: Record<string, unknown>;
    motion?: {
      in?: (typeof SCENE_MOTION_IN)[number];
      stagger?: number;
      ease?: (typeof SCENE_MOTION_EASE)[number];
      hold?: number;
    };
  };
  lyrics?: { source?: "plan"; block?: "plain" | "none" };
  audio?: { source?: "plan" | "none"; bed?: boolean };
  note?: string;
  generation?: { by?: SceneGenerationBy; model?: string; approved_at?: string };
};

// Storyboard columns the IELTS templates add so the canvas language is visible
// on the shot card. sceneToRow writes these keys; the templates' buildColumns
// creates the matching columns from these ids.
export const SCENE_COLUMN_IDS = {
  kind: "custom-4",
  region: "custom-5",
  motion: "custom-6",
  beat: "custom-7",
  source: "custom-8"
} as const;

export const SCENE_COLUMN_LABELS: Record<keyof typeof SCENE_COLUMN_IDS, { en: string; zh: string }> = {
  kind: { en: "Kind", zh: "画面" },
  region: { en: "Region", zh: "区域" },
  motion: { en: "Motion", zh: "动效" },
  beat: { en: "Beat", zh: "节拍" },
  source: { en: "Source", zh: "来源" }
};

const SCENE_ID_PATTERN = /^[a-z0-9-]{2,32}$/;
const DURATION_MIN = 0.8;
const DURATION_MAX = 12;
const STAGGER_MAX = 0.6;

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Structural checks mirroring scene.schema.json — no schema dependency needed. */
export function validateScene(value: unknown): string[] {
  const problems: string[] = [];
  if (typeof value !== "object" || value === null) return ["scene is not an object"];
  const scene = value as Record<string, unknown>;

  if (scene["scene_version"] !== SCENE_SCHEMA_VERSION) {
    problems.push(`scene_version must be ${SCENE_SCHEMA_VERSION}`);
  }
  if (typeof scene["id"] !== "string" || !SCENE_ID_PATTERN.test(scene["id"])) {
    problems.push("id must match ^[a-z0-9-]{2,32}$");
  }
  if (!SCENE_CATEGORIES.includes(scene["category"] as SceneCategory)) {
    problems.push(`category must be one of ${SCENE_CATEGORIES.join(", ")}`);
  }
  if (typeof scene["style"] !== "string" || scene["style"].length === 0) {
    problems.push("style must be a non-empty string");
  }
  if (!isNumber(scene["duration"]) || scene["duration"] < DURATION_MIN || scene["duration"] > DURATION_MAX) {
    problems.push(`duration must be a number between ${DURATION_MIN} and ${DURATION_MAX}`);
  }

  const illustration = scene["illustration"];
  if (typeof illustration !== "object" || illustration === null) {
    problems.push("illustration is required");
    return problems;
  }
  const ill = illustration as Record<string, unknown>;
  if (!SCENE_ILLUSTRATION_KINDS.includes(ill["kind"] as SceneIllustrationKind)) {
    problems.push(`illustration.kind must be one of ${SCENE_ILLUSTRATION_KINDS.join(", ")}`);
  }
  if (!SCENE_REGIONS.includes(ill["region"] as SceneRegion)) {
    problems.push(`illustration.region must be one of ${SCENE_REGIONS.join(", ")}`);
  }
  if (ill["params"] !== undefined && (typeof ill["params"] !== "object" || ill["params"] === null)) {
    problems.push("illustration.params must be an object");
  }
  if (ill["motion"] !== undefined) {
    const motion = ill["motion"] as Record<string, unknown>;
    if (motion["in"] !== undefined && !SCENE_MOTION_IN.includes(motion["in"] as never)) {
      problems.push(`motion.in must be one of ${SCENE_MOTION_IN.join(", ")}`);
    }
    if (motion["stagger"] !== undefined && (!isNumber(motion["stagger"]) || motion["stagger"] < 0 || motion["stagger"] > STAGGER_MAX)) {
      problems.push(`motion.stagger must be between 0 and ${STAGGER_MAX}`);
    }
    if (motion["ease"] !== undefined && !SCENE_MOTION_EASE.includes(motion["ease"] as never)) {
      problems.push(`motion.ease must be one of ${SCENE_MOTION_EASE.join(", ")}`);
    }
    if (motion["hold"] !== undefined && (!isNumber(motion["hold"]) || motion["hold"] < 0)) {
      problems.push("motion.hold must be a non-negative number");
    }
  }

  const beat = scene["beat"];
  if (beat !== undefined) {
    if (typeof beat !== "object" || beat === null) {
      problems.push("beat must be an object");
    } else {
      const b = beat as Record<string, unknown>;
      for (const key of ["start", "end"]) {
        if (b[key] !== undefined && !isNumber(b[key])) problems.push(`beat.${key} must be a number`);
      }
      if (b["line_index"] !== undefined && (!Number.isInteger(b["line_index"]) || (b["line_index"] as number) < 0)) {
        problems.push("beat.line_index must be a non-negative integer");
      }
      if (b["role"] !== undefined && !SCENE_ROLES.includes(b["role"] as SceneRole)) {
        problems.push(`beat.role must be one of ${SCENE_ROLES.join(", ")}`);
      }
    }
  }

  if (scene["note"] !== undefined && typeof scene["note"] !== "string") problems.push("note must be a string");
  if (typeof scene["note"] === "string" && scene["note"].length > 160) problems.push("note must be at most 160 characters");

  const generation = scene["generation"];
  if (generation !== undefined) {
    if (typeof generation !== "object" || generation === null) {
      problems.push("generation must be an object");
    } else {
      const g = generation as Record<string, unknown>;
      if (g["by"] !== undefined && !SCENE_GENERATION_BY.includes(g["by"] as SceneGenerationBy)) {
        problems.push(`generation.by must be one of ${SCENE_GENERATION_BY.join(", ")}`);
      }
    }
  }

  return problems;
}

function isCanvasScene(value: unknown): value is CanvasScene {
  return validateScene(value).length === 0;
}

export function parseScene(value: unknown): CanvasScene | null {
  return isCanvasScene(value) ? value : null;
}

/** "tiles @ top — A E I O U" — the illustration as one readable line. */
export function formatSceneContent(scene: CanvasScene): string {
  const params = scene.illustration.params ?? {};
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined) continue;
    if (Array.isArray(value)) {
      if (value.length) parts.push(value.map((item) => String(item)).join(" "));
    } else if (typeof value === "object") {
      parts.push(`${key}=${JSON.stringify(value)}`);
    } else if (typeof value === "string") {
      parts.push(`${key}=${value}`);
    } else {
      parts.push(`${key}=${String(value)}`);
    }
  }
  const summary = parts.join(" ");
  return summary ? `${scene.illustration.kind} @ ${scene.illustration.region} — ${summary}` : `${scene.illustration.kind} @ ${scene.illustration.region}`;
}

/** "scale · .18 · out" — the motion as one readable cell. */
export function formatSceneMotion(scene: CanvasScene): string {
  const motion = scene.illustration.motion ?? {};
  const parts: string[] = [motion.in ?? "rise"];
  if (isNumber(motion.stagger) && motion.stagger > 0) parts.push(`.${motion.stagger.toString().replace(/^0\./, "")}`);
  if (motion.ease && motion.ease !== "out") parts.push(motion.ease);
  if (isNumber(motion.hold) && motion.hold > 0) parts.push(`hold ${motion.hold}s`);
  return parts.join(" · ");
}

/** "hook @ 0.8–4.9" — where the scene sits in the voice. */
export function formatSceneBeat(scene: CanvasScene): string {
  const beat = scene.beat;
  if (!beat) return "";
  const role = beat.role ?? "";
  if (isNumber(beat.start) && isNumber(beat.end)) {
    return `${role ? `${role} ` : ""}${beat.start}–${beat.end}`;
  }
  if (role) return role;
  if (typeof beat.line_index === "number") return `line ${beat.line_index}`;
  return "";
}

export type SceneRowFields = Pick<StoryboardRow, "scene" | "duration" | "content" | "note" | "customValues">;

export function sceneToRow(scene: CanvasScene): SceneRowFields {
  const beat = formatSceneBeat(scene);
  const customValues: Record<string, string> = {
    [SCENE_SCHEMA_KEY]: JSON.stringify(scene),
    [SCENE_COLUMN_IDS.kind]: scene.illustration.kind,
    [SCENE_COLUMN_IDS.region]: scene.illustration.region,
    [SCENE_COLUMN_IDS.motion]: formatSceneMotion(scene),
    [SCENE_COLUMN_IDS.source]: scene.generation?.by ?? ""
  };
  if (beat) customValues[SCENE_COLUMN_IDS.beat] = beat;
  return {
    scene: scene.id,
    duration: String(scene.duration),
    content: formatSceneContent(scene),
    note: scene.note ?? "",
    customValues
  };
}

export type SceneFromRow =
  | { ok: true; scene: CanvasScene }
  | { ok: false; reason: string };

/**
 * Rebuild the scene from a storyboard row. The canonical copy in customValues
 * is authoritative for everything except the fields the shot card itself
 * edits (id, duration, note). A row without a canonical copy is still
 * readable if the Kind/Region columns were filled in by hand.
 */
export function rowToScene(row: StoryboardRow): SceneFromRow {
  const custom = row.customValues ?? {};
  const parsed = parseJson(custom[SCENE_SCHEMA_KEY]);

  if (parsed && typeof parsed === "object") {
    const problems = validateScene(parsed);
    if (problems.length) return { ok: false, reason: `canonical scene invalid: ${problems.join("; ")}` };
    const canonical = parsed as CanvasScene;
    const scene: CanvasScene = {
      ...canonical,
      id: SCENE_ID_PATTERN.test(row.scene.trim()) ? row.scene.trim() : canonical.id,
      duration: parseDuration(row.duration) ?? canonical.duration,
      note: row.note
    };
    return { ok: true, scene };
  }

  const kind = custom[SCENE_COLUMN_IDS.kind];
  const region = custom[SCENE_COLUMN_IDS.region];
  if (!kind || !region) {
    return { ok: false, reason: "no canonical scene in customValues and no Kind/Region columns to rebuild from" };
  }
  if (!SCENE_ILLUSTRATION_KINDS.includes(kind as SceneIllustrationKind) || !SCENE_REGIONS.includes(region as SceneRegion)) {
    return { ok: false, reason: `hand-built row has unknown illustration ${kind} @ ${region}` };
  }
  const duration = parseDuration(row.duration);
  if (duration === null) return { ok: false, reason: "hand-built row has no readable duration" };

  const category = custom["scene_category"] as SceneCategory | undefined;
  return {
    ok: true,
    scene: {
      scene_version: SCENE_SCHEMA_VERSION,
      id: row.scene.trim() || "hand-scene",
      category: category && SCENE_CATEGORIES.includes(category) ? category : "speaking",
      style: custom["scene_style"] ?? category ?? "hand",
      duration,
      illustration: { kind: kind as SceneIllustrationKind, region: region as SceneRegion, params: { raw: row.content } }
    }
  };
}

function parseJson(value: string | undefined): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

function parseDuration(value: string): number | null {
  const trimmed = value.trim().replace(/s$/i, "");
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}
