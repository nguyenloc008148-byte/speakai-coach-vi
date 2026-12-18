import {
  DailyGoalMinutes,
  InterviewConfig,
  LearningRoadmap,
  PlacementReport,
  ProviderSettings,
  SessionHistoryEntry,
  SpeechAnalysisEntry,
  VocabCard,
} from '../types';

export const BACKUP_SCHEMA_VERSION = 1;

export interface SpeakAIBackupPayload {
  app: 'SpeakAI-Coach';
  schemaVersion: number;
  exportedAtIso: string;
  includesApiKeys: boolean;
  data: {
    history?: SessionHistoryEntry[];
    vocab?: VocabCard[];
    placements?: PlacementReport[];
    roadmap?: LearningRoadmap | null;
    speechAnalyses?: SpeechAnalysisEntry[];
    dailyGoalMinutes?: DailyGoalMinutes;
    interviewConfig?: InterviewConfig;
    prefs?: Record<string, unknown>;
    providers?: ProviderSettings;
  };
}

export interface BuildBackupInput {
  includeApiKeys: boolean;
  history: SessionHistoryEntry[];
  vocab: VocabCard[];
  placements: PlacementReport[];
  roadmap: LearningRoadmap | null;
  speechAnalyses: SpeechAnalysisEntry[];
  dailyGoalMinutes: DailyGoalMinutes;
  interviewConfig?: InterviewConfig;
  prefs?: Record<string, unknown>;
  providers?: ProviderSettings;
}

/**
 * Builds a clean JSON backup payload. By default `includeApiKeys` is false so API keys
 * are strictly omitted unless the user explicitly opts in.
 */
export function buildBackupPayload(input: BuildBackupInput): SpeakAIBackupPayload {
  const payload: SpeakAIBackupPayload = {
    app: 'SpeakAI-Coach',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAtIso: new Date().toISOString(),
    includesApiKeys: Boolean(input.includeApiKeys),
    data: {
      history: input.history,
      vocab: input.vocab,
      placements: input.placements,
      roadmap: input.roadmap,
      speechAnalyses: input.speechAnalyses,
      dailyGoalMinutes: input.dailyGoalMinutes,
      ...(input.interviewConfig ? { interviewConfig: input.interviewConfig } : {}),
      ...(input.prefs ? { prefs: input.prefs } : {}),
    },
  };

  if (input.includeApiKeys && input.providers) {
    payload.data.providers = input.providers;
  }

  return payload;
}

export function serializeBackup(input: BuildBackupInput): string {
  return JSON.stringify(buildBackupPayload(input), null, 2);
}

export interface ParsedBackupResult {
  ok: true;
  payload: SpeakAIBackupPayload;
  summary: {
    historyCount: number;
    vocabCount: number;
    placementCount: number;
    hasRoadmap: boolean;
    analysesCount: number;
    hasProviders: boolean;
  };
}

export interface ParsedBackupError {
  ok: false;
  error: string;
}

export function parseBackupJson(rawText: string): ParsedBackupResult | ParsedBackupError {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'File JSON không hợp lệ.' };
    }
    if (parsed.app !== 'SpeakAI-Coach' || !parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, error: 'Đây không phải file sao lưu hợp lệ của SpeakAI Coach.' };
    }

    const data = parsed.data as SpeakAIBackupPayload['data'];
    const history = Array.isArray(data.history) ? data.history : [];
    const vocab = Array.isArray(data.vocab) ? data.vocab : [];
    const placements = Array.isArray(data.placements) ? data.placements : [];
    const speechAnalyses = Array.isArray(data.speechAnalyses) ? data.speechAnalyses : [];
    const hasRoadmap = Boolean(data.roadmap && Array.isArray(data.roadmap.days));
    const hasProviders = Boolean(
      data.providers && Array.isArray(data.providers.providers) && data.providers.providers.length > 0,
    );

    return {
      ok: true,
      payload: {
        app: 'SpeakAI-Coach',
        schemaVersion: Number(parsed.schemaVersion) || 1,
        exportedAtIso: String(parsed.exportedAtIso || new Date().toISOString()),
        includesApiKeys: Boolean(parsed.includesApiKeys && hasProviders),
        data: {
          history,
          vocab,
          placements,
          roadmap: hasRoadmap ? data.roadmap : null,
          speechAnalyses,
          dailyGoalMinutes:
            data.dailyGoalMinutes === 5 ||
            data.dailyGoalMinutes === 7 ||
            data.dailyGoalMinutes === 10 ||
            data.dailyGoalMinutes === 14 ||
            data.dailyGoalMinutes === 15 ||
            data.dailyGoalMinutes === 20 ||
            data.dailyGoalMinutes === 30
              ? data.dailyGoalMinutes
              : undefined,
          interviewConfig: data.interviewConfig,
          prefs: data.prefs,
          ...(hasProviders ? { providers: data.providers } : {}),
        },
      },
      summary: {
        historyCount: history.length,
        vocabCount: vocab.length,
        placementCount: placements.length,
        hasRoadmap,
        analysesCount: speechAnalyses.length,
        hasProviders,
      },
    };
  } catch {
    return { ok: false, error: 'Không thể đọc file JSON. Vui lòng kiểm tra lại định dạng file.' };
  }
}
