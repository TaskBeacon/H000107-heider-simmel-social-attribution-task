import {
  BlockUnit,
  StimBank,
  SubInfo,
  TaskSettings,
  TrialBuilder,
  mountTaskApp,
  next_trial_id,
  parsePsyflowConfig,
  reset_trial_counter,
  set_trial_context,
  type CompiledTrial
} from "psyflow-web";

import { runTrial } from "./src/run_trial";

const TASK_ID = "H000107-heider-simmel-social-attribution-task";

const movieAssetUrls: Record<string, string> = {
  movie_social_helping: new URL("./assets/animations/social_helping.mp4", import.meta.url).href,
  movie_social_chasing: new URL("./assets/animations/social_chasing.mp4", import.meta.url).href,
  movie_mechanical_bounce: new URL("./assets/animations/mechanical_bounce.mp4", import.meta.url).href,
  movie_mechanical_conveyor: new URL("./assets/animations/mechanical_conveyor.mp4", import.meta.url).href,
  movie_random_drift_a: new URL("./assets/animations/random_drift_a.mp4", import.meta.url).href,
  movie_random_drift_b: new URL("./assets/animations/random_drift_b.mp4", import.meta.url).href
};

type SettingsView = TaskSettings & Record<string, unknown>;

async function loadConfig() {
  const response = await fetch(new URL("./config/config.yaml", import.meta.url));
  if (!response.ok) {
    throw new Error(`Failed to load config: ${response.status} ${response.statusText}`);
  }
  return parsePsyflowConfig(await response.text(), import.meta.url);
}

function triggerMap(settings: SettingsView): Record<string, number> {
  const raw = settings.triggers as Record<string, unknown>;
  const nested = raw?.map;
  return (nested && typeof nested === "object" ? nested : raw) as Record<string, number>;
}

function signalStage(
  stimBank: StimBank,
  id: string,
  trigger: number,
  trialIndex: number
): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: id,
    block_id: id,
    trial_index: trialIndex,
    condition: id
  }).excludeFromReduced();
  const unit = trial.unit(id).addStim(stimBank.get("blank"));
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: 0.001,
    valid_keys: [],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: "blank"
  });
  unit.show({ duration: 0.001, onset_trigger: trigger });
  return trial.build();
}

function waitScreen(
  stimBank: StimBank,
  id: string,
  stimId: string,
  trialIndex: number,
  trigger?: number
): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: id,
    block_id: id,
    trial_index: trialIndex,
    condition: id
  }).excludeFromReduced();
  const unit = trial.unit(id).addStim(stimBank.get(stimId));
  set_trial_context(unit, {
    trial_id: id,
    phase: id,
    deadline_s: null,
    valid_keys: ["space"],
    block_id: id,
    condition_id: id,
    task_factors: { stage: id },
    stim_id: stimId
  });
  unit.waitAndContinue({ keys: ["space"], onset_trigger: trigger });
  return trial.build();
}

export function buildTrials(
  subject: Record<string, string | number>,
  base: SettingsView,
  stimBank: StimBank
): CompiledTrial[] {
  const demo = subject.preview_mode === "demo";
  const subjectId = subject.subject_id ?? (demo ? "demo" : "");
  if (!String(subjectId).trim()) throw new Error("Missing subject_id");
  const settings = TaskSettings.from_dict({
    ...base, ...(demo ? base.demo_settings as object : {}), block_seed: [null]
  });
  settings.add_subinfo({ subject_id: demo ? `demo-${subjectId}` : subjectId });
  reset_trial_counter();
  const triggers = triggerMap(settings);
  const trials: CompiledTrial[] = [
    signalStage(stimBank, "experiment_start", triggers.experiment_start, -3),
    waitScreen(stimBank, "instruction", "instruction", -2)
  ];
  const blockId = "animation_block";
  trials.push(signalStage(stimBank, "block_start", triggers.block_start, -1));
  const block = new BlockUnit({
    block_id: blockId,
    block_idx: 0,
    settings,
    n_trials: Number(settings.trial_per_block)
  }).generate_conditions({ weights: settings.resolve_condition_weights() });

  const expected = demo ? 3 : 6;
  if (block.conditions.length !== expected || new Set(block.conditions).size !== expected) {
    throw new Error(`Expected ${expected} unique clips`);
  }
  block.conditions.forEach((condition, trialIndex) => {
    const trial = new TrialBuilder({
      trial_id: next_trial_id(),
      block_id: blockId,
      trial_index: trialIndex,
      condition
    });
    trial.setTrialState("subject_id", subjectId);
    trial.setTrialState("run_mode", demo ? "demo" : "human");
    trial.setTrialState("synthetic_fixture", demo);
    trial.setTrialState("schedule_seed", block.seed);
    runTrial(trial, condition, { settings, stimBank, block_id: blockId, block_idx: 0 });
    trials.push(trial.build());
  });

  trials.push(
    signalStage(stimBank, "block_end", triggers.block_end, Number(settings.total_trials)),
    waitScreen(
      stimBank,
      "good_bye",
      "good_bye",
      Number(settings.total_trials) + 1,
      triggers.goodbye_onset
    ),
    signalStage(
      stimBank,
      "experiment_end",
      triggers.experiment_end,
      Number(settings.total_trials) + 2
    )
  );
  return trials;
}

export async function main(root: HTMLElement): Promise<void> {
  const parsed = await loadConfig();
  const settings = TaskSettings.from_dict(parsed.task_config) as SettingsView;
  settings.triggers = parsed.trigger_config;
  for (const [stimId, assetUrl] of Object.entries(movieAssetUrls)) {
    const spec = parsed.stim_config[stimId];
    if (!spec || spec.type !== "movie") {
      throw new Error(`Missing movie stimulus in config: ${stimId}`);
    }
    spec.filename = assetUrl;
  }
  const stimBank = new StimBank(parsed.stim_config);
  await mountTaskApp({
    root,
    task_id: TASK_ID,
    task_name: "几何图形运动描述任务",
    task_description: "每段无声动画播放两遍。请先自由描述发生了什么，然后完成一道判断题。",
    settings,
    subInfo: new SubInfo(parsed.subform_config),
    stimBank,
    buildTrials: (subject) => buildTrials(subject, settings, stimBank)
  });
}

export default main;
