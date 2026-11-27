# IELTS migration audit — previous pipeline → MkBoard fork

**2026-11-27 · scope:** everything the previous generation pipeline built —
`~/Desktop/ielts-tips-video` (render engine) + `~/rescue-storage-20261121/content-pipeline`
(strategy, voice, atoms, review board) — checked against the new pipeline layer
(`ielts-channel` fork of MkBoard + `scene.schema.json` + the scene-schema bridge).

Verdict per asset class, then the verification-suite log. **Nothing was found lost.**
One item is flagged *presence-unverified* (remote host offline), not lost: see LoRAs.

## 1. Skills — 8/8 categories migrated, byte-checked

Source: `content-pipeline/strategy/styles/*.json` + `taste/*.taste.md`.
Target: `apps/desktop/src/ielts-seeds.ts` (8 skill families + 8 project templates).

| check | result |
|---|---|
| every category has a skill family + template | 8/8 |
| `accentHex` == style `palette.accent` | 8/8 |
| `enDescription` == style `note` (the intent line) | 8/8 |
| full palette (bg/ink/accent) present in skill content | 8/8 |
| motion pace carried into content | 8/8 |
| taste skill text embedded **verbatim** (listening, reading — the only taste files) | 2/2 |
| "Non-negotiables" section with the 4 enforced rules in every family | 8/8 |
| gallery: 12 system templates (4 upstream + 8 IELTS), **0 stale user copies** | OK |
| skill non-negotiables agree with the taste files (≤2 consecutive same-kind == never three consecutive) | OK |

## 2. LoRAs — wiring verified in every production entry point

- Production voice adapter **v5** (`F:\TED_STUFF\tts-lab2\out\v5\checkpoint-epoch-7`,
  promoted 2026-11-26, 12/12 blind win) is referenced consistently by **5/5** entry points:
  `voice/pace-tools/genbatch.ps1`, `scripts/run_prod_gen.ps1`, `scripts/run_retake_gen.ps1`,
  `scripts/qwen_voice_service.py`, `scripts/voice_qwen_say.py`.
- The previous champion (`e1-lr2e5/checkpoint-epoch-6`) is retained as the documented
  REVERT path in `run_prod_gen.ps1`.
- Training and evidence assets intact locally: `voice/dataset` 48 MB (manifest + wav),
  `voice/recording` 467 MB, `voice/refs_clean` 5.2 MB, `voice/bakeoff` 348 MB
  (round 11 answers/verdicts/runs, per-round adapters).
- ⚠️ **Presence-unverified, not lost:** the `.safetensors` files themselves live on the
  Windows GPU box (F:), which was unreachable this run (`ssh dev-250 … No route to
  host`). The wiring above proves where every consumer looks; re-run this audit when
  the box is up to close the loop.

## 3. Memories — handoffs, lessons, scene history

- Handoffs intact: `HANDOFF-2026-11-23-voice-a2.md`, `HANDOFF-2026-11-25-content-strategy.md`,
  `HANDOFF-2026-11-26-skills.md` (38 KB), `HANDOFF-2026-11-26-v5-charts.md`, `NIGHT-2026-11-26.md`,
  engine `HANDOFF.md` + `AGENTS.md` (10.4 KB lessons).
- Distilled experience is carried into the new pipeline as data: the four enforced rules
  (never draw spoken words · never the middle band · ≤6 s shots · on screen within 1 s)
  are in the schema doc, the taste files, and **all 8** MkBoard skill families.
- Scene history: `strategy/scenes/*.json` (the spelling-slip storyboard + vowels scene)
  round-trip through MkBoard rows **bit-identical** — enforced by the test suite below.
- Task-folder scratch copies (`verify_engine.sh`, `visual_template.py`, `pause_pass.py`)
  are all OLDER than the pipeline canonicals (diff shows the pipeline copies are
  supersets) — superseded, not lost.

## 4. Optimizations — every gate still passes (run this audit)

| gate | result |
|---|---|
| `content-pipeline/scripts/verify_engine.sh --quick` | **ENGINE OK** (34 atoms 0 errors; compiler + sidecar selftests; sidecars reproduce hand-written ones; board pages OK; brand 3× name rule 14/14 scripts) |
| `ielts-tips-video/scripts/check_pii.py --selftest` | PASS (planted name detected; copied lesson prose flagged) |
| `ielts-tips-video/scripts/frame_gate.py --selftest` | 7/7 |
| desk: `test_directions.py` / `test_worklog.py` / `script_lint.py --selftest` | 8 / 5 / 8 groups OK |
| `visual_template.py` + `strategy/visual-templates-v2.json` registry | present in pipeline |

## 5. New pipeline suite (MkBoard fork, `ielts-channel`)

| check | result |
|---|---|
| `pnpm typecheck` | clean |
| `pnpm test:scene-schema` (8 checks) | 8 pass / 0 fail, ×2 runs |
| `seed-ielts.mjs` ×2 runs | idempotent: `created: 0`, `removed stale: 0`, sample project reads back clean |
| store after seeding | 12 templates (12 system, 0 user), 22 skills |
| canonical scene files vs fork copy (`src/scene.schema.json`) | vendored, contract unchanged |

## Conclusion

Skills (8/8), taste (2/2 verbatim), LoRA wiring (5/5), training data + bakeoff
evidence, handoff memories, distilled rules (8/8 families), and every
optimization gate: **confirmed present and passing in the new pipeline layer.**
Open item for next time the Windows box is online: `dir F:\TED_STUFF\tts-lab2\out\v5`
to prove the adapter binaries sit where all five consumers point.
