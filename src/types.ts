export type CoachRole =
  | 'ielts_examiner'
  | 'friendly_chat'
  | 'job_interview'
  | 'workplace_comm'
  | 'debate_partner'
  | 'shadowing_coach'
  | 'pronunciation_drill'
  | 'roleplay_scenario'
  | 'storytelling'
  | 'vocabulary_builder';
export type VoiceName = string;

export type ProviderKind = 'gemini-live' | 'openai-realtime' | 'openai-chat';

export interface Provider {
  id: string;
  name: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  reportModel?: string;
  keys: string[];
  keyIndex: number;
}

export interface ProviderSettings {
  providers: Provider[];
  voiceProviderId: string | null;
  reportProviderId: string | null;
}

export type ConnectionPhase = 'idle' | 'connecting' | 'connected';
export type ReportStatus = 'idle' | 'loading' | 'ready' | 'failed';

export type InterviewType = 'hr_screening' | 'technical_domain' | 'behavioral_star';
export type TargetLevel = 'B1' | 'B2' | 'C1';
export type SpeechSpeed = 0.7 | 0.8 | 0.85 | 0.9 | 1.0 | 1.15;

export interface InterviewConfig {
  position: string;
  jobDescription: string;
  experienceSummary: string;
  interviewType: InterviewType;
  targetLevel: TargetLevel;
  speechSpeed: SpeechSpeed;
  presetId?: string;
}

export interface VocabCard {
  id: string;
  word: string;
  phonetic?: string;
  definition: string;
  contextSentence: string;
  timestamp: string;
  tags?: string[];
  sourceQuestion?: string;
}

export interface FeedbackLog {
  id: string;
  userSpoke: string;
  betterAlternative: string;
  explanation: string;
  type: 'grammar' | 'vocabulary' | 'pronunciation';
  timestamp: string;
  sourceQuestion?: string;
}

export type TranscriptRole = 'user' | 'model';

export interface TranscriptEntry {
  id: string;
  role: TranscriptRole;
  text: string;
  done: boolean;
}

export interface CriterionScore {
  key: 'fluency' | 'lexical' | 'grammar' | 'pronunciation';
  label: string;
  band: number;
  comment: string;
}

export interface InterviewEvaluation {
  relevanceScore: number; // 0-100
  relevanceComment: string;
  starScore: number; // 0-100
  starComment: string;
  domainVocabGood: string[];
  domainVocabMissing: string[];
  sampleAnswerNatural: string;
  sampleAnswerAdvanced: string;
}

export interface SessionReport {
  overallBand: number;
  criteria: CriterionScore[];
  strengths: string[];
  improvements: string[];
  interviewEvaluation?: InterviewEvaluation;
}

export interface SessionStats {
  durationSeconds: number;
  activeSpeakingSeconds?: number;
  wordsRecordedCount: number;
  correctionsCount: number;
  estimatedBandScore: number;
}

export type TopicCategory =
  | 'free'
  | 'ielts_part1'
  | 'ielts_part2'
  | 'ielts_part3'
  | 'interview'
  | 'workplace'
  | 'debate'
  | 'shadowing'
  | 'pronunciation'
  | 'roleplay'
  | 'storytelling'
  | 'vocab_drill'
  | 'custom';

export interface PracticeTopic {
  id: string;
  category: TopicCategory;
  title: string;
  titleVi?: string;
  titleFa: string;
  prompt: string;
  cueBullets?: string[];
  prepSeconds?: number;
  speakSeconds?: number;
}

export interface SessionHistoryEntry {
  id: string;
  dateIso: string;
  role: CoachRole;
  topicTitle?: string;
  durationSeconds: number;
  activeSpeakingSeconds?: number;
  wordsRecordedCount: number;
  correctionsCount: number;
  overallBand: number;
  reportStatus: 'ready' | 'failed';
  report: SessionReport;
  transcript?: TranscriptEntry[];
  feedbackLogs?: FeedbackLog[];
  vocabCards?: VocabCard[];
}

export type AppTab = 'practice' | 'progress' | 'history' | 'more';

export type ThemeMode = 'light' | 'dark';

export type SupportLevel = 'basic' | 'intermediate' | 'advanced';

export interface OnboardingProfile {
  completed: boolean;
  goals: string[];
  roleOrIndustry: string;
  interests: string[];
  customInterest: string;
  confidenceLevel: 1 | 2 | 3 | 4 | 5;
  biggestBlocker: string;
  dailyGoalMinutes: DailyGoalMinutes;
  roadmapMonths: RoadmapDurationMonths;
  tutorName: string;
  tutorGender: 'female' | 'male';
  speechSpeed: SpeechSpeed;
  correctionStyle: 'gentle_end_of_turn' | 'end_of_session_summary';
  updatedAtIso: string;
}

export interface GamificationState {
  xp: number;
  activeSecondsByDate: Record<string, number>;
  streakFreezes: number;
  frozenDates: string[];
  lastFreezeAwardMilestone: number;
  dailyQuestsDate: string;
  dailyRetryDrillsCount: number;
  dailyMiniGameOrFlashcardCount: number;
  claimedQuestIds: string[];
  unlockedAchievementIds: string[];
  totalRetryDrills: number;
  totalMiniGames: number;
}

export interface AuthUserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isGuest: boolean;
}

export type CefrLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2';

export type CoreSkillKey =
  | 'pronunciation'
  | 'fluency'
  | 'grammar'
  | 'vocabulary'
  | 'speed'
  | 'coherence';

export type SkillScoreMap = Record<CoreSkillKey, number>;

export interface PlacementExampleError {
  category: 'grammar' | 'vocabulary' | 'pronunciation' | 'fluency';
  title: string;
  userQuote: string;
  betterVersion: string;
  explanationVi: string;
}

export interface PlacementReport {
  id: string;
  dateIso: string;
  cefrLevel: CefrLevel;
  overallScore: number; // 0..100
  estimatedWpm: number;
  skills: SkillScoreMap;
  topStrengths: string[];
  topWeaknesses: PlacementExampleError[];
  summaryVi: string;
  summaryEn: string;
  source: 'ai' | 'heuristic';
  isReassessment?: boolean;
  vocabDistribution?: Record<CefrLevel, number>;
  nextLevelGapPct?: number;
  fillerWordsCount?: number;
}

export type RoadmapDurationMonths = 1 | 2 | 3;
export type DailyGoalMinutes = 5 | 7 | 10 | 14 | 15 | 20 | 30;
export type FocusGoalId =
  | 'daily_comm'
  | 'workplace'
  | 'job_interview'
  | 'ielts'
  | 'pronunciation_fillers';

export type RoadmapTaskAction =
  | 'voice_session'
  | 'shadowing'
  | 'pronunciation'
  | 'flashcards'
  | 'speech_analyzer'
  | 'reassessment';

export interface RoadmapTask {
  id: string;
  titleVi: string;
  titleEn: string;
  descriptionVi: string;
  descriptionEn: string;
  minutes: number;
  action: RoadmapTaskAction;
  role?: CoachRole;
  topicId?: string;
  skillTags: CoreSkillKey[];
  completed: boolean;
  completedAtIso?: string;
}

export interface RoadmapDay {
  dayNumber: number; // 1..28 / 56 / 84
  weekNumber: number; // 1..4 / 8 / 12
  dayOfWeek: number; // 1..7
  themeVi: string;
  themeEn: string;
  isWeeklyReview?: boolean;
  isMilestoneReassessment?: boolean;
  tasks: RoadmapTask[];
}

export interface RoadmapPhase {
  phaseIndex: number;
  titleVi: string;
  titleEn: string;
  goalVi: string;
  goalEn: string;
  startWeek: number;
  endWeek: number;
}

export interface LearningRoadmap {
  id: string;
  createdAtIso: string;
  updatedAtIso: string;
  durationMonths: RoadmapDurationMonths;
  totalWeeks: number;
  dailyMinutes: DailyGoalMinutes;
  focusGoals: FocusGoalId[];
  startCefr: CefrLevel;
  targetCefr: CefrLevel;
  prioritySkills: CoreSkillKey[];
  adaptiveFocusNotes: string[];
  phases: RoadmapPhase[];
  days: RoadmapDay[];
  aiRefined?: boolean;
}

export interface SpeechRewriteItem {
  id: string;
  userSpoke: string;
  betterNatural: string;
  explanationVi: string;
  category: 'grammar' | 'vocabulary' | 'pronunciation' | 'fluency';
}

export interface SpeechAnalysisEntry {
  id: string;
  dateIso: string;
  source: 'recording' | 'upload';
  fileName?: string;
  durationSeconds: number;
  transcript: string;
  wpm: number;
  fillerCount: number;
  fillerDensityPct: number;
  topFillers: string[];
  recurringWeaknesses: string[];
  rewrites: SpeechRewriteItem[];
  skills: SkillScoreMap;
  overallScore: number;
  cefrLevel: CefrLevel;
  summaryVi: string;
}

export interface RecurringMistakeSummary {
  id: string;
  category: 'grammar' | 'vocabulary' | 'pronunciation' | 'fluency';
  pattern: string;
  count: number;
  latestExample: string;
  betterVersion: string;
  explanation: string;
}

export interface ProgressTimelinePoint {
  id: string;
  dateIso: string;
  label: string;
  source: 'session' | 'placement' | 'analyzer';
  overallScore: number;
  cefrLevel: CefrLevel;
  skills: SkillScoreMap;
}
