// Research scaffold: push our IELTS templates + skills into the store so the gallery can list them.
import { MkboardStore } from "../src/main/database.ts";
import { IELTS_TEMPLATE_SEEDS, IELTS_SKILL_FAMILIES } from "../src/ielts-seeds.ts";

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
const after = store.listSkills?.() ?? [];
for (const t of IELTS_TEMPLATE_SEEDS) {
  if (templates.some((x) => x.name === t.enName)) continue;
  const skill = after.find((s) => s.name === IELTS_SKILL_FAMILIES.find((f) => f.familyId === t.skillFamilyId)?.enName);
  store.createTemplate({
    name: t.enName,
    description: t.enDescription,
    columns: typeof t.buildColumns === "function" ? t.buildColumns("en") : [],
    storyboardSkillId: skill?.id ?? after[0]?.id ?? "storyboard-split"
  });
  made++;
}
console.log("created:", made);
console.log("after:", (store.listSkills?.() ?? []).length, "skills,", (store.listTemplates?.() ?? []).length, "templates");
for (const t of store.listTemplates?.() ?? []) console.log(" -", t.name);
