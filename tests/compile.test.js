import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { StimBank, TaskSettings, parsePsyflowConfig } from "psyflow-web";
import configText from "../config/config.yaml?raw";
import manifest from "../assets/animations/manifest.json";
import { buildTrials } from "../main.ts";

const parsed = parsePsyflowConfig(configText);
const base = TaskSettings.from_dict(parsed.task_config);
base.triggers = parsed.trigger_config;
const bank = new StimBank(parsed.stim_config);
function compile(demo = false) {
  return buildTrials({subject_id: 107, preview_mode: demo ? "demo" : "human"}, base, bank)
    .filter(t => !t.exclude_from_reduced);
}

it("isolates preview timing, block seeds, and the six-clip protocol", () => {
  const preview = compile(true);
  const human = compile();
  expect(preview).toHaveLength(3);
  expect(human).toHaveLength(6);
  expect(base.total_trials).toBe(6);
  expect(compile().map(t => t.condition)).toEqual(human.map(t => t.condition));
  expect(preview[0].trial_state.schedule_seed).not.toBe(human[0].trial_state.schedule_seed);
  for (const [trials, demo] of [[preview, true], [human, false]]) {
    expect(trials.map(t => t.trial_state.motion_family).sort()).toEqual(
      Array(demo ? 1 : 2).fill(["mechanical", "random", "social"]).flat().sort());
    for (const {units, trial_state: row} of trials) {
      expect(row).toMatchObject({subject_id: 107, synthetic_fixture: demo,
        run_mode: demo ? "demo" : "human", schedule_seed: expect.any(Number)});
      expect(units.map(u => u.unit_label)).toEqual(["fixation", "animation_first", "replay_interval",
        "animation_second", "narrative_response", "motion_family_judgment", "inter_trial_interval"]);
      for (const i of [1, 3]) {
        expect(units[i].context.stim_id).toBe(row.movie_stim_id);
        expect(units[i].duration).toBe(demo ? 1 : 15);
        expect(units[i].op).toBe("show");
      }
      expect(units[4].response_cfg.keys).toEqual(["return"]);
      expect(units[5].response_cfg.keys).toEqual(["1", "2", "3"]);
    }
  }
});

it("verifies the six movies and their mapping", () => {
  const trials = compile();
  const source = readFileSync(resolve(import.meta.dirname, "../main.ts"), "utf8");
  for (const clip of manifest.animations) {
    const movie = trials.find(t => t.condition === clip.condition).trial_state.movie_stim_id;
    expect(source).toContain(`${movie}: new URL("./assets/animations/${clip.filename}", import.meta.url)`);
    const bytes = readFileSync(resolve(import.meta.dirname, "../assets/animations", clip.filename));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(clip.sha256);
  }
});

it("preserves a timed-out draft without scoring a missing classification", () => {
  const trial = compile()[0];
  const result = {};
  for (const finalize of trial.finalizers) {
    finalize({units: {
      narrative_response: {response_text: "  两个🔺 ", timeout_triggered: true},
      motion_family_judgment: {timeout_triggered: true, rt: 8}
    }}, {}, {setTrialState: (key, value) => { result[key] = value; }});
  }
  expect(result).toMatchObject({narrative_text: "两个🔺", narrative_character_count: 3,
    narrative_timeout: true, judgment_timeout: true, judgment_correct: null, judgment_rt: null, outcome: null});
});
