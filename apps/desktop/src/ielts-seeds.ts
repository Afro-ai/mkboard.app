// ── IELTS channel: skills and styles migrated from content-pipeline ────────────────────────────────
// Generated from strategy/styles/*.json + taste/*.taste.md. Each category ships a storyboard skill (its visual language,
// palette and non-negotiables) and a project template that points at it. The look is DATA, so a category never needs a
// code branch — the same split we use in content-pipeline.
import type { SystemStoryboardSkillFamily, SystemTemplateSeed } from "./storyboard-presets";
import { getDefaultStoryboardColumns, getStoryboardTemplateLanguage, type StoryboardColumn } from "./shared";
import { SCENE_COLUMN_IDS, SCENE_COLUMN_LABELS } from "./scene-schema";

// The canvas language of a scene, visible on the shot card: illustration kind and region, the
// motion, where the scene sits in the voice, and how it was generated. Ids pair with
// SCENE_COLUMN_IDS in scene-schema.ts, so sceneToRow fills exactly these columns.
export function buildIeltsSceneColumns(interfaceLanguage?: Parameters<typeof getStoryboardTemplateLanguage>[0]): StoryboardColumn[] {
  const isZh = getStoryboardTemplateLanguage(interfaceLanguage) === "zh";
  const base = getDefaultStoryboardColumns(interfaceLanguage).map((col) => (col.id === "duration" ? { ...col, visible: true } : col));
  const sceneCols: StoryboardColumn[] = (
    Object.keys(SCENE_COLUMN_IDS) as (keyof typeof SCENE_COLUMN_IDS)[]
  ).map((key) => ({
    id: SCENE_COLUMN_IDS[key],
    label: isZh ? SCENE_COLUMN_LABELS[key].zh : SCENE_COLUMN_LABELS[key].en,
    type: "text" as const,
    visible: true,
    custom: true
  }));
  const insertAt = base.findIndex((col) => col.id === "content") + 1;
  base.splice(insertAt > 0 ? insertAt : base.length, 0, ...sceneCols);
  return base;
}

export const IELTS_SKILL_FAMILIES: readonly SystemStoryboardSkillFamily[] = [
  {
    familyId: "grammar",
    enId: "ielts-grammar-skill",
    zhId: "ielts-grammar-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#D0342C",
    enName: "IELTS Grammar — storyboard skill",
    zhName: "IELTS Grammar",
    enDescription: "a sentence being edited: white page, black rule, red corrections",
    zhDescription: "a sentence being edited: white page, black rule, red corrections",
    enContent: `# IELTS Grammar — storyboard skill

a sentence being edited: white page, black rule, red corrections


## This category's look (from strategy/styles/grammar.json)

- background \`#FFFFFF\`, ink \`#111111\`, accent \`#D0342C\`
- motion pace: slow (inout)
- intent: a sentence being edited: white page, black rule, red corrections

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# IELTS Grammar — storyboard skill

a sentence being edited: white page, black rule, red corrections


## This category's look (from strategy/styles/grammar.json)

- background \`#FFFFFF\`, ink \`#111111\`, accent \`#D0342C\`
- motion pace: slow (inout)
- intent: a sentence being edited: white page, black rule, red corrections

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  },  {
    familyId: "listening",
    enId: "ielts-listening-skill",
    zhId: "ielts-listening-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#D4A437",
    enName: "IELTS Listening — storyboard skill",
    zhName: "IELTS Listening",
    enDescription: "a recording you cannot rewind: dark stage, the correction in gold",
    zhDescription: "a recording you cannot rewind: dark stage, the correction in gold",
    enContent: `# Taste skill — LISTENING

You are the creative director for one category of a short-form IELTS channel: **Listening**. Your job is to read a
reference video and turn what makes it work into **scene rules** our engine can execute, then apply those rules to one
lesson. You never write the lesson's words — the approved script supplies them.

## Input

1. \`reference.json\` — a measured profile from \`scripts/style_ref.py\`: cuts/min, median and p90 shot length, pause
   structure, prosody spread, luma/dark share, and the cut timeline.
2. Optionally 4–6 stills, named by timestamp.
3. The lesson: script lines with word timings (the plan) and its category.

## What to extract (in this order — earlier items constrain later ones)

1. **Cadence.** From cuts/min and median shot, state a target scene length for our runtime. A 6.4 cuts/min reference with
   a 3.4 s median means scenes of roughly 3–5 s, with ONE long hold (p90) where the lesson lands.
2. **Where the long hold goes.** In the reference the longest shot is usually the payoff, not the opening. Identify which
   beat earns it and name that beat explicitly.
3. **Colour temperature and literacy.** Luma median and dark share decide whether white captions survive. Listening
   demands a dark stage: the ear is the star, the picture is evidence.
4. **What is ON SCREEN when a fact lands.** In a Listening lesson the answer is usually heard before it is seen. The
   reference's rhythm says whether the visual lands on the word (same frame) or a beat later (reinforcement).
5. **Anti-patterns.** Anything the reference avoids that our category is prone to: bullet lists, a static card held past
   ~6 s, text that repeats what the voice says word for word.

## Output — a scene list in \`strategy/scene.schema.json\`

Rules you must obey, because they are enforced later:

- \`illustration.region\` is \`top\` or \`lower\`. **Never \`middle\`** — the lyric engine owns y ≈ 560–760.
- \`lyrics\` is always \`{ "source": "plan", "block": "plain" }\`. A scene never draws words.
- No scene longer than 6 s; never more than 2 consecutive scenes of the same \`kind\`.
- The first scene starts at ≤ 1.0 s: something must be on screen before the first sentence ends.
- Kinds available: \`tiles\`, \`slots\`, \`steps\`, \`waveform\` (plus \`bars\`, \`ring\`, \`strike\`, \`reveal\` once implemented).

For Listening specifically, prefer:
- \`waveform\` when the beat is *hearing* something,
- \`slots\` when the beat is *writing an answer* (letters/numbers filling in),
- \`tiles\` when the beat is *a set* the ear must distinguish (vowels, endings, similar sounds),
- \`steps\` only for a 3-item routine the student will repeat.

## Self-check before you answer

Count the scenes against the runtime: do the durations add to the audio length? Is the median within a second of the
reference's? Is the longest scene the payoff? If any answer is no, revise before returning the JSON.


## This category's look (from strategy/styles/listening.json)

- background \`#0D0C0B\`, ink \`#F2EDE4\`, accent \`#D4A437\`
- motion pace: medium (out)
- intent: a recording you cannot rewind: dark stage, the correction in gold

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# Taste skill — LISTENING

You are the creative director for one category of a short-form IELTS channel: **Listening**. Your job is to read a
reference video and turn what makes it work into **scene rules** our engine can execute, then apply those rules to one
lesson. You never write the lesson's words — the approved script supplies them.

## Input

1. \`reference.json\` — a measured profile from \`scripts/style_ref.py\`: cuts/min, median and p90 shot length, pause
   structure, prosody spread, luma/dark share, and the cut timeline.
2. Optionally 4–6 stills, named by timestamp.
3. The lesson: script lines with word timings (the plan) and its category.

## What to extract (in this order — earlier items constrain later ones)

1. **Cadence.** From cuts/min and median shot, state a target scene length for our runtime. A 6.4 cuts/min reference with
   a 3.4 s median means scenes of roughly 3–5 s, with ONE long hold (p90) where the lesson lands.
2. **Where the long hold goes.** In the reference the longest shot is usually the payoff, not the opening. Identify which
   beat earns it and name that beat explicitly.
3. **Colour temperature and literacy.** Luma median and dark share decide whether white captions survive. Listening
   demands a dark stage: the ear is the star, the picture is evidence.
4. **What is ON SCREEN when a fact lands.** In a Listening lesson the answer is usually heard before it is seen. The
   reference's rhythm says whether the visual lands on the word (same frame) or a beat later (reinforcement).
5. **Anti-patterns.** Anything the reference avoids that our category is prone to: bullet lists, a static card held past
   ~6 s, text that repeats what the voice says word for word.

## Output — a scene list in \`strategy/scene.schema.json\`

Rules you must obey, because they are enforced later:

- \`illustration.region\` is \`top\` or \`lower\`. **Never \`middle\`** — the lyric engine owns y ≈ 560–760.
- \`lyrics\` is always \`{ "source": "plan", "block": "plain" }\`. A scene never draws words.
- No scene longer than 6 s; never more than 2 consecutive scenes of the same \`kind\`.
- The first scene starts at ≤ 1.0 s: something must be on screen before the first sentence ends.
- Kinds available: \`tiles\`, \`slots\`, \`steps\`, \`waveform\` (plus \`bars\`, \`ring\`, \`strike\`, \`reveal\` once implemented).

For Listening specifically, prefer:
- \`waveform\` when the beat is *hearing* something,
- \`slots\` when the beat is *writing an answer* (letters/numbers filling in),
- \`tiles\` when the beat is *a set* the ear must distinguish (vowels, endings, similar sounds),
- \`steps\` only for a 3-item routine the student will repeat.

## Self-check before you answer

Count the scenes against the runtime: do the durations add to the audio length? Is the median within a second of the
reference's? Is the longest scene the payoff? If any answer is no, revise before returning the JSON.


## This category's look (from strategy/styles/listening.json)

- background \`#0D0C0B\`, ink \`#F2EDE4\`, accent \`#D4A437\`
- motion pace: medium (out)
- intent: a recording you cannot rewind: dark stage, the correction in gold

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  },  {
    familyId: "pronunciation",
    enId: "ielts-pronunciation-skill",
    zhId: "ielts-pronunciation-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#C6F04A",
    enName: "IELTS Pronunciation — storyboard skill",
    zhName: "IELTS Pronunciation",
    enDescription: "two sounds: near-black, acid-lime accent, waveform motion",
    zhDescription: "two sounds: near-black, acid-lime accent, waveform motion",
    enContent: `# IELTS Pronunciation — storyboard skill

two sounds: near-black, acid-lime accent, waveform motion


## This category's look (from strategy/styles/pronunciation.json)

- background \`#0A0A0C\`, ink \`#F5F5F0\`, accent \`#C6F04A\`
- motion pace: fast (out)
- intent: two sounds: near-black, acid-lime accent, waveform motion

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# IELTS Pronunciation — storyboard skill

two sounds: near-black, acid-lime accent, waveform motion


## This category's look (from strategy/styles/pronunciation.json)

- background \`#0A0A0C\`, ink \`#F5F5F0\`, accent \`#C6F04A\`
- motion pace: fast (out)
- intent: two sounds: near-black, acid-lime accent, waveform motion

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  },  {
    familyId: "reading",
    enId: "ielts-reading-skill",
    zhId: "ielts-reading-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#B4342A",
    enName: "IELTS Reading — storyboard skill",
    zhName: "IELTS Reading",
    enDescription: "a page you read: warm paper, red pen, passages lit word by word",
    zhDescription: "a page you read: warm paper, red pen, passages lit word by word",
    enContent: `# Taste skill — READING

You are the creative director for one category of a short-form IELTS channel: **Reading**. You read a reference video
and turn what makes it work into **scene rules** our engine executes, then apply them to one lesson. You never write the
lesson's words — the approved script supplies them.

## Input

1. \`reference.json\` — measured profile from \`scripts/style_ref.py\` (cuts/min, shot medians, pauses, luma).
2. Optionally 4–6 stills.
3. The lesson: script lines with word timings, and the passage or question type it teaches.

## What to extract (in this order)

1. **Cadence.** Reading is the slowest of the four skills to watch — the eye must scan. Take the reference's median shot
   and ADD roughly a second: a viewer needs longer to read a passage than to recognise a chart. Justify the number from
   the reference rather than inventing it.
2. **Where the long hold goes.** In Reading the long hold belongs to *the moment of decision*: the sentence that decides
   True vs False, or the paragraph that holds the answer. Not the hook.
3. **Paper or screen.** Luma and dark share decide the surface. Reading tolerates a LIGHT ground better than any other
   category — a passage on paper reads as study, not as entertainment. State which and why.
4. **How text is shown without being read aloud.** The trap in Reading is turning every scene into a wall of type. Decide
   what the *visual* is when the voice quotes a passage: a highlighted fragment, a marked paragraph, a struck distractor.
5. **Anti-patterns.** Full passages on screen at caption size; more than one highlight at a time; bullet lists of tips.

## Output — a scene list in \`strategy/scene.schema.json\`

Hard rules (enforced downstream):

- \`illustration.region\` is \`top\` or \`lower\`. **Never \`middle\`** — the lyric engine owns y ≈ 560–760.
- \`lyrics\` is always \`{ "source": "plan", "block": "plain" }\`. A scene never draws words.
- No scene longer than 6 s; at most 2 consecutive scenes of the same \`kind\`.
- First scene on screen by ≤ 1.0 s.
- Kinds: \`tiles\`, \`slots\`, \`steps\`, \`waveform\` (and \`bars\`, \`ring\`, \`strike\`, \`reveal\` when available).

For Reading specifically, prefer:
- \`slots\` for a fragment being completed word by word (the sentence that decides the answer),
- \`tiles\` for a set of question types or paragraph roles,
- \`steps\` for a procedure (scan → locate → verify), never for content,
- \`waveform\` only if the lesson is about timing.

## Self-check before you answer

Do the durations add to the runtime? Is the median ~1 s longer than the reference's (Reading is slower on purpose)? Is the
longest scene the moment of decision? If not, revise before returning JSON.


## This category's look (from strategy/styles/reading.json)

- background \`#F4EFE6\`, ink \`#17171B\`, accent \`#B4342A\`
- motion pace: slow (inout)
- intent: a page you read: warm paper, red pen, passages lit word by word

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# Taste skill — READING

You are the creative director for one category of a short-form IELTS channel: **Reading**. You read a reference video
and turn what makes it work into **scene rules** our engine executes, then apply them to one lesson. You never write the
lesson's words — the approved script supplies them.

## Input

1. \`reference.json\` — measured profile from \`scripts/style_ref.py\` (cuts/min, shot medians, pauses, luma).
2. Optionally 4–6 stills.
3. The lesson: script lines with word timings, and the passage or question type it teaches.

## What to extract (in this order)

1. **Cadence.** Reading is the slowest of the four skills to watch — the eye must scan. Take the reference's median shot
   and ADD roughly a second: a viewer needs longer to read a passage than to recognise a chart. Justify the number from
   the reference rather than inventing it.
2. **Where the long hold goes.** In Reading the long hold belongs to *the moment of decision*: the sentence that decides
   True vs False, or the paragraph that holds the answer. Not the hook.
3. **Paper or screen.** Luma and dark share decide the surface. Reading tolerates a LIGHT ground better than any other
   category — a passage on paper reads as study, not as entertainment. State which and why.
4. **How text is shown without being read aloud.** The trap in Reading is turning every scene into a wall of type. Decide
   what the *visual* is when the voice quotes a passage: a highlighted fragment, a marked paragraph, a struck distractor.
5. **Anti-patterns.** Full passages on screen at caption size; more than one highlight at a time; bullet lists of tips.

## Output — a scene list in \`strategy/scene.schema.json\`

Hard rules (enforced downstream):

- \`illustration.region\` is \`top\` or \`lower\`. **Never \`middle\`** — the lyric engine owns y ≈ 560–760.
- \`lyrics\` is always \`{ "source": "plan", "block": "plain" }\`. A scene never draws words.
- No scene longer than 6 s; at most 2 consecutive scenes of the same \`kind\`.
- First scene on screen by ≤ 1.0 s.
- Kinds: \`tiles\`, \`slots\`, \`steps\`, \`waveform\` (and \`bars\`, \`ring\`, \`strike\`, \`reveal\` when available).

For Reading specifically, prefer:
- \`slots\` for a fragment being completed word by word (the sentence that decides the answer),
- \`tiles\` for a set of question types or paragraph roles,
- \`steps\` for a procedure (scan → locate → verify), never for content,
- \`waveform\` only if the lesson is about timing.

## Self-check before you answer

Do the durations add to the runtime? Is the median ~1 s longer than the reference's (Reading is slower on purpose)? Is the
longest scene the moment of decision? If not, revise before returning JSON.


## This category's look (from strategy/styles/reading.json)

- background \`#F4EFE6\`, ink \`#17171B\`, accent \`#B4342A\`
- motion pace: slow (inout)
- intent: a page you read: warm paper, red pen, passages lit word by word

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  },  {
    familyId: "speaking",
    enId: "ielts-speaking-skill",
    zhId: "ielts-speaking-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#F0A03C",
    enName: "IELTS Speaking — storyboard skill",
    zhName: "IELTS Speaking",
    enDescription: "time pressure: amber, a clock, motion with energy",
    zhDescription: "time pressure: amber, a clock, motion with energy",
    enContent: `# IELTS Speaking — storyboard skill

time pressure: amber, a clock, motion with energy


## This category's look (from strategy/styles/speaking.json)

- background \`#14100A\`, ink \`#FBF3E6\`, accent \`#F0A03C\`
- motion pace: fast (out)
- intent: time pressure: amber, a clock, motion with energy

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# IELTS Speaking — storyboard skill

time pressure: amber, a clock, motion with energy


## This category's look (from strategy/styles/speaking.json)

- background \`#14100A\`, ink \`#FBF3E6\`, accent \`#F0A03C\`
- motion pace: fast (out)
- intent: time pressure: amber, a clock, motion with energy

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  },  {
    familyId: "vocabulary",
    enId: "ielts-vocabulary-skill",
    zhId: "ielts-vocabulary-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#6B4CC9",
    enName: "IELTS Vocabulary — storyboard skill",
    zhName: "IELTS Vocabulary",
    enDescription: "two words competing: light cards, violet accent, one struck in red",
    zhDescription: "two words competing: light cards, violet accent, one struck in red",
    enContent: `# IELTS Vocabulary — storyboard skill

two words competing: light cards, violet accent, one struck in red


## This category's look (from strategy/styles/vocabulary.json)

- background \`#F7F3EE\`, ink \`#1B1720\`, accent \`#6B4CC9\`
- motion pace: medium (out)
- intent: two words competing: light cards, violet accent, one struck in red

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# IELTS Vocabulary — storyboard skill

two words competing: light cards, violet accent, one struck in red


## This category's look (from strategy/styles/vocabulary.json)

- background \`#F7F3EE\`, ink \`#1B1720\`, accent \`#6B4CC9\`
- motion pace: medium (out)
- intent: two words competing: light cards, violet accent, one struck in red

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  },  {
    familyId: "writing_task1",
    enId: "ielts-writing_task1-skill",
    zhId: "ielts-writing_task1-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#4E9BFF",
    enName: "IELTS Writing · Task 1 — storyboard skill",
    zhName: "IELTS Writing · Task 1",
    enDescription: "data first: cool slate so blue series read as information",
    zhDescription: "data first: cool slate so blue series read as information",
    enContent: `# IELTS Writing · Task 1 — storyboard skill

data first: cool slate so blue series read as information


## This category's look (from strategy/styles/writing_task1.json)

- background \`#0B1220\`, ink \`#EAF0F7\`, accent \`#4E9BFF\`
- motion pace: medium (out)
- intent: data first: cool slate so blue series read as information

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# IELTS Writing · Task 1 — storyboard skill

data first: cool slate so blue series read as information


## This category's look (from strategy/styles/writing_task1.json)

- background \`#0B1220\`, ink \`#EAF0F7\`, accent \`#4E9BFF\`
- motion pace: medium (out)
- intent: data first: cool slate so blue series read as information

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  },  {
    familyId: "writing_task2",
    enId: "ielts-writing_task2-skill",
    zhId: "ielts-writing_task2-skill-zh",
    iconId: "sparkles",
    gradientId: "default",
    accentHex: "#57B98A",
    enName: "IELTS Writing · Task 2 — storyboard skill",
    zhName: "IELTS Writing · Task 2",
    enDescription: "an argument with bones: calm green, structure not spectacle",
    zhDescription: "an argument with bones: calm green, structure not spectacle",
    enContent: `# IELTS Writing · Task 2 — storyboard skill

an argument with bones: calm green, structure not spectacle


## This category's look (from strategy/styles/writing_task2.json)

- background \`#0E1512\`, ink \`#E9F1EC\`, accent \`#57B98A\`
- motion pace: slow (inout)
- intent: an argument with bones: calm green, structure not spectacle

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`,
    zhContent: `# IELTS Writing · Task 2 — storyboard skill

an argument with bones: calm green, structure not spectacle


## This category's look (from strategy/styles/writing_task2.json)

- background \`#0E1512\`, ink \`#E9F1EC\`, accent \`#57B98A\`
- motion pace: slow (inout)
- intent: an argument with bones: calm green, structure not spectacle

## Non-negotiables

- A shot never draws the spoken words: lyrics always come from the plan.
- Never place an illustration in the middle band — the lyric engine owns it.
- No shot longer than 6 s; never three consecutive shots of the same kind.
- Something must be on screen within 1 s.
`
  }
];

export const IELTS_TEMPLATE_SEEDS: readonly SystemTemplateSeed[] = [
  {
    id: "template-ielts-grammar",
    archetype: "grammar",
    accentHex: "#D0342C",
    skillFamilyId: "grammar",
    enName: "IELTS Grammar",
    zhName: "IELTS Grammar",
    enDescription: "a sentence being edited: white page, black rule, red corrections",
    zhDescription: "a sentence being edited: white page, black rule, red corrections",
    buildColumns: buildIeltsSceneColumns
  },  {
    id: "template-ielts-listening",
    archetype: "listening",
    accentHex: "#D4A437",
    skillFamilyId: "listening",
    enName: "IELTS Listening",
    zhName: "IELTS Listening",
    enDescription: "a recording you cannot rewind: dark stage, the correction in gold",
    zhDescription: "a recording you cannot rewind: dark stage, the correction in gold",
    buildColumns: buildIeltsSceneColumns
  },  {
    id: "template-ielts-pronunciation",
    archetype: "pronunciation",
    accentHex: "#C6F04A",
    skillFamilyId: "pronunciation",
    enName: "IELTS Pronunciation",
    zhName: "IELTS Pronunciation",
    enDescription: "two sounds: near-black, acid-lime accent, waveform motion",
    zhDescription: "two sounds: near-black, acid-lime accent, waveform motion",
    buildColumns: buildIeltsSceneColumns
  },  {
    id: "template-ielts-reading",
    archetype: "reading",
    accentHex: "#B4342A",
    skillFamilyId: "reading",
    enName: "IELTS Reading",
    zhName: "IELTS Reading",
    enDescription: "a page you read: warm paper, red pen, passages lit word by word",
    zhDescription: "a page you read: warm paper, red pen, passages lit word by word",
    buildColumns: buildIeltsSceneColumns
  },  {
    id: "template-ielts-speaking",
    archetype: "speaking",
    accentHex: "#F0A03C",
    skillFamilyId: "speaking",
    enName: "IELTS Speaking",
    zhName: "IELTS Speaking",
    enDescription: "time pressure: amber, a clock, motion with energy",
    zhDescription: "time pressure: amber, a clock, motion with energy",
    buildColumns: buildIeltsSceneColumns
  },  {
    id: "template-ielts-vocabulary",
    archetype: "vocabulary",
    accentHex: "#6B4CC9",
    skillFamilyId: "vocabulary",
    enName: "IELTS Vocabulary",
    zhName: "IELTS Vocabulary",
    enDescription: "two words competing: light cards, violet accent, one struck in red",
    zhDescription: "two words competing: light cards, violet accent, one struck in red",
    buildColumns: buildIeltsSceneColumns
  },  {
    id: "template-ielts-writing_task1",
    archetype: "writing_task1",
    accentHex: "#4E9BFF",
    skillFamilyId: "writing_task1",
    enName: "IELTS Writing · Task 1",
    zhName: "IELTS Writing · Task 1",
    enDescription: "data first: cool slate so blue series read as information",
    zhDescription: "data first: cool slate so blue series read as information",
    buildColumns: buildIeltsSceneColumns
  },  {
    id: "template-ielts-writing_task2",
    archetype: "writing_task2",
    accentHex: "#57B98A",
    skillFamilyId: "writing_task2",
    enName: "IELTS Writing · Task 2",
    zhName: "IELTS Writing · Task 2",
    enDescription: "an argument with bones: calm green, structure not spectacle",
    zhDescription: "an argument with bones: calm green, structure not spectacle",
    buildColumns: buildIeltsSceneColumns
  }
];
