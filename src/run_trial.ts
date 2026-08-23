import {
  set_trial_context,
  type StimBank,
  type TaskSettings,
  type TrialBuilder,
  type TrialSnapshot
} from "psyflow-web";

import { countNarrativeWords, resolveCondition } from "./utils";

type SettingsView = TaskSettings & Record<string, unknown>;

function triggerMap(settings: SettingsView): Record<string, number> {
  const raw = settings.triggers as Record<string, unknown>;
  const nested = raw?.map;
  return (nested && typeof nested === "object" ? nested : raw) as Record<string, number>;
}

function state(snapshot: TrialSnapshot, label: string): Record<string, unknown> {
  return snapshot.units[label] ?? {};
}

export function runTrial(
  trial: TrialBuilder,
  condition: string,
  options: { settings: SettingsView; stimBank: StimBank; block_id: string; block_idx: number }
): TrialBuilder {
  const { settings, stimBank, block_id: blockId, block_idx: blockIdx } = options;
  const plan = resolveCondition(settings, condition);
  const triggers = triggerMap(settings);
  const taskFactors = {
    motion_family: plan.motion_family,
    movie_stim_id: plan.movie_stim_id,
    correct_key: plan.correct_key,
    block_idx: blockIdx
  };

  Object.entries({
    condition_id: plan.condition_id,
    condition: plan.condition_id,
    ...taskFactors
  }).forEach(([key, value]) => trial.setTrialState(key, value));

  const addContext = (
    unit: ReturnType<TrialBuilder["unit"]>,
    phase: string,
    deadline: number,
    validKeys: string[],
    stimId: string,
    stimFeatures?: Record<string, unknown>
  ) => set_trial_context(unit, {
    trial_id: trial.trial_id,
    phase,
    deadline_s: deadline,
    valid_keys: validKeys,
    block_id: blockId,
    condition_id: plan.condition_id,
    task_factors: taskFactors,
    stim_id: stimId,
    stim_features: stimFeatures
  });

  const fixationDuration = Number(settings.fixation_duration_s);
  const fixation = trial.unit("fixation").addStim(stimBank.get("fixation"));
  addContext(fixation, "fixation", fixationDuration, [], "fixation");
  fixation.show({ duration: fixationDuration, onset_trigger: triggers.fixation_onset }).to_dict();

  const animationDuration = Number(settings.animation_duration_s);
  const first = trial.unit("animation_first").addStim(stimBank.get(plan.movie_stim_id));
  addContext(first, "animation_first", animationDuration, [], plan.movie_stim_id, {
    playback_index: 1,
    motion_family: plan.motion_family
  });
  first.captureResponse({
    keys: [],
    duration: animationDuration,
    onset_trigger: triggers[`${plan.motion_family}_animation_onset`],
    terminate_on_response: false
  }).to_dict();

  const replayDuration = Number(settings.replay_interval_s);
  const replay = trial.unit("replay_interval").addStim(stimBank.get("fixation"));
  addContext(replay, "replay_interval", replayDuration, [], "fixation");
  replay.show({ duration: replayDuration, onset_trigger: triggers.replay_interval_onset }).to_dict();

  const second = trial.unit("animation_second").addStim(stimBank.get(plan.movie_stim_id));
  addContext(second, "animation_second", animationDuration, [], plan.movie_stim_id, {
    playback_index: 2,
    motion_family: plan.motion_family
  });
  second.captureResponse({
    keys: [],
    duration: animationDuration,
    onset_trigger: triggers.animation_replay_onset,
    terminate_on_response: false
  }).to_dict();

  const submitKey = String(settings.submit_key);
  const narrativeDuration = Number(settings.narrative_response_window_s);
  const narrative = trial.unit("narrative_response").addStim(
    stimBank.get("narrative_prompt"),
    stimBank.get("narrative_entry"),
    stimBank.get("narrative_submit_hint")
  );
  addContext(
    narrative,
    "narrative_response",
    narrativeDuration,
    [submitKey],
    "narrative_prompt+narrative_entry+narrative_submit_hint",
    { response_mode: "open_narrative" }
  );
  narrative.captureResponse({
    keys: [submitKey],
    duration: narrativeDuration,
    onset_trigger: triggers.narrative_onset,
    response_trigger: { [submitKey]: triggers.narrative_submit },
    timeout_trigger: triggers.narrative_timeout,
    terminate_on_response: true
  }).to_dict();

  const judgmentKeys = (settings.judgment_keys as unknown[]).map(String);
  const judgmentDuration = Number(settings.judgment_response_window_s);
  const judgment = trial.unit("motion_family_judgment").addStim(
    stimBank.get("judgment_prompt"),
    stimBank.get("judgment_option_social"),
    stimBank.get("judgment_option_mechanical"),
    stimBank.get("judgment_option_random")
  );
  addContext(
    judgment,
    "motion_family_judgment",
    judgmentDuration,
    judgmentKeys,
    "judgment_prompt+judgment_options",
    { response_mode: "three_alternative_forced_choice" }
  );
  judgment.captureResponse({
    keys: judgmentKeys,
    correct_keys: [plan.correct_key],
    duration: judgmentDuration,
    onset_trigger: triggers.judgment_onset,
    response_trigger: {
      [judgmentKeys[0]]: triggers.judgment_social,
      [judgmentKeys[1]]: triggers.judgment_mechanical,
      [judgmentKeys[2]]: triggers.judgment_random
    },
    timeout_trigger: triggers.judgment_timeout,
    terminate_on_response: true
  }).to_dict();

  const itiDuration = Number(settings.iti_duration_s);
  const iti = trial.unit("inter_trial_interval").addStim(stimBank.get("fixation"));
  addContext(iti, "inter_trial_interval", itiDuration, [], "fixation");
  iti.show({ duration: itiDuration, onset_trigger: triggers.iti_onset }).to_dict();

  trial.finalize((snapshot, _runtime, helpers) => {
    const narrativeState = state(snapshot, "narrative_response");
    const judgmentState = state(snapshot, "motion_family_judgment");
    const narrativeText = typeof narrativeState.response_text === "string"
      ? narrativeState.response_text.trim()
      : "";
    const narrativeKey = typeof narrativeState.response === "string" ? narrativeState.response : "";
    const judgmentKey = typeof judgmentState.response === "string" ? judgmentState.response : "";
    const judgmentCorrect = judgmentKey ? judgmentKey === plan.correct_key : null;
    const values: Record<string, unknown> = {
      narrative_text: narrativeText,
      narrative_word_count: countNarrativeWords(narrativeText),
      narrative_character_count: narrativeText.length,
      narrative_submit_key: narrativeKey,
      narrative_rt: typeof narrativeState.rt === "number" ? narrativeState.rt : null,
      narrative_timeout: narrativeState.timeout_triggered === true || !narrativeKey,
      judgment_key: judgmentKey,
      judgment_rt: typeof judgmentState.rt === "number" ? judgmentState.rt : null,
      judgment_correct: judgmentCorrect,
      judgment_timeout: judgmentState.timeout_triggered === true || !judgmentKey,
      outcome: typeof judgmentCorrect === "boolean" ? Number(judgmentCorrect) : null
    };
    Object.entries(values).forEach(([key, value]) => helpers.setTrialState(key, value));
  });

  return trial;
}

export { runTrial as run_trial };
export default runTrial;
