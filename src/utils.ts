import type { TaskSettings } from "psyflow-web";

export interface ConditionSpec {
  condition_id: string;
  motion_family: "social" | "mechanical" | "random";
  movie_stim_id: string;
  correct_key: string;
}

type SettingsView = TaskSettings & Record<string, unknown>;

export function resolveCondition(settings: SettingsView, condition: unknown): ConditionSpec {
  const conditionId = String(condition).trim();
  const familyByCondition = settings.condition_family as Record<string, ConditionSpec["motion_family"]>;
  const movieByCondition = settings.condition_movie as Record<string, string>;
  const familyKeyMap = settings.family_key_map as Record<string, string>;
  const family = familyByCondition[conditionId];
  const movieStimId = movieByCondition[conditionId];
  if (!family || !movieStimId) {
    throw new Error(`Unsupported social-attribution condition: ${conditionId}`);
  }
  const correctKey = String(familyKeyMap[family] ?? "");
  if (!correctKey) {
    throw new Error(`Missing response key for motion family: ${family}`);
  }
  return {
    condition_id: conditionId,
    motion_family: family,
    movie_stim_id: movieStimId,
    correct_key: correctKey
  };
}

export function countNarrativeWords(text: string): number {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

