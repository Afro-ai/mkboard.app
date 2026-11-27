// One place where the channel's own skills and templates join the app's built-ins.
// Additive on purpose: nothing in the upstream lists is edited, so an upstream update cannot silently drop our work.
import { SYSTEM_STORYBOARD_SKILL_FAMILIES, SYSTEM_PROJECT_TEMPLATE_SEEDS } from "./storyboard-presets";
import { IELTS_SKILL_FAMILIES, IELTS_TEMPLATE_SEEDS } from "./ielts-seeds";

export const ALL_SKILL_FAMILIES = [...SYSTEM_STORYBOARD_SKILL_FAMILIES, ...IELTS_SKILL_FAMILIES];
export const ALL_TEMPLATE_SEEDS = [...SYSTEM_PROJECT_TEMPLATE_SEEDS, ...IELTS_TEMPLATE_SEEDS];
