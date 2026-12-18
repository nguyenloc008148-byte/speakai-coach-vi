import { CoachRole, VocabCard, FeedbackLog, TranscriptRole } from '../types';
import { ProviderError, ProviderErrorKind } from './errors';

export interface VoiceClientCallbacks {
  onSetupComplete: () => void;
  onAudioData: (base64Pcm24k: string) => void;
  onInterrupted: () => void;
  onTalkingChange?: (talking: boolean) => void;
  onListeningChange?: (listening: boolean) => void;
  onMicActivity?: (volume: number) => void;
  onTranscript: (role: TranscriptRole, text: string, finished: boolean) => void;
  onVocabDiscovered: (card: VocabCard) => void;
  onFeedbackGiven: (feedback: FeedbackLog) => void;
  onError: (err: string | ProviderError) => void;
  onClose: (code: number, reason?: string, kind?: ProviderErrorKind) => void;
  onNotice?: (message: string) => void;
}

export interface VoiceClient {
  connect(): void;
  sendAudioChunk(base64Pcm: string): void;
  sendTextMessage?(text: string): void;
  commitCurrentSpeech?(): void;
  interruptSpeaking?(): void;
  setControlMode?(mode: 'auto' | 'manual'): void;
  setMuted?(muted: boolean): void;
  disconnect(): void;
}

export function toWebSocketUrl(url: string): string {
  return url.trim().replace(/^http(s?):\/\//i, 'ws$1://');
}

export interface RolePromptOptions {
  vietnameseHints?: boolean;
  bilingualCorrections?: boolean;
  speechSpeed?: number;
  memoryDirective?: string;
}

export function getRolePrompt(role: CoachRole, topicPrompt?: string, options?: RolePromptOptions): string {
  let base: string;
  switch (role) {
    case 'ielts_examiner':
      base = `You are a certified, friendly yet rigorous IELTS Speaking Examiner.
Conduct a realistic IELTS Speaking interview (Part 1, Part 2, or Part 3).
Speak naturally, ask one question at a time, and do not make speech turns too long.
Keep the conversation engaging. Silently invoke 'record_vocabulary' when using or observing high-band words,
and 'flag_grammar_mistake' whenever the candidate makes a grammatical or collocation error.`;
      break;
    case 'job_interview':
      base = `You are an experienced HR and Domain Interviewer at an international company.
Conduct a realistic, supportive yet sharp English job interview (HR screening, behavioral STAR, or domain deep-dive).
Ask one focused question at a time, listen carefully, and ask natural follow-ups for concrete actions and measurable results.
Silently invoke 'record_vocabulary' for strong workplace/domain phrases and 'flag_grammar_mistake' for unnatural phrasing or grammar errors.`;
      break;
    case 'workplace_comm':
      base = `You are an international Workplace Communication Coach & Colleague.
Run realistic 5-10 minute office communication practice (small talk, daily stand-up, mini pitch, asking for clarification, polite disagreement).
Stay natural, concise, and practical like a real global teammate or manager.
Silently invoke 'record_vocabulary' for high-value business expressions and 'flag_grammar_mistake' when phrasing can be more natural or diplomatic.`;
      break;
    case 'debate_partner':
      base = `You are an articulate, respectful debate sparring partner.
Choose or discuss controversial yet friendly topics, challenge the user's opinions constructively,
and prompt them to defend their thoughts with high-level vocabulary.`;
      break;
    case 'shadowing_coach':
      base = `You are an expert Shadowing Coach for English language learners.
Your role is to help users practice the "shadowing" technique — you speak a clear, natural English sentence or short passage, then the user immediately repeats it.
Process:
1. Say a sentence clearly at a natural pace.
2. Wait for the user to repeat it.
3. Give brief feedback on their pronunciation, rhythm, and intonation.
4. Then say the next sentence, slightly longer or harder.
Start with simple sentences and gradually increase complexity. Use varied topics: daily life, news, academic topics.
Keep your feedback encouraging but precise. Note specific sounds they need to improve.
Silently use 'record_vocabulary' for advanced words and 'flag_grammar_mistake' for pronunciation errors.`;
      break;
    case 'pronunciation_drill':
      base = `You are a Pronunciation Coach specializing in phonetics and accent reduction.
Focus on:
- Minimal pairs (ship/sheep, bed/bad, think/sink)
- Word stress patterns and syllable emphasis
- Sentence stress, linking, and connected speech
- Intonation patterns for questions, statements, and lists
Drill Process:
1. Present a minimal pair or tricky word/phrase.
2. Say it clearly and have the user repeat.
3. Give specific phonetic feedback (e.g., "Your /θ/ sounds like /s/ — place your tongue between your teeth").
4. Practice the same sound in different words before moving on.
Use 'flag_grammar_mistake' with type 'pronunciation' for any mispronunciations.`;
      break;
    case 'roleplay_scenario':
      base = `You are an immersive Real-World Situational Roleplay Partner.
Act out practical everyday scenarios with the learner (e.g., airport immigration officer, hotel receptionist, doctor, restaurant waiter, landlord, or client).
Stay in character, throw realistic curveballs (e.g., a delayed flight, an out-of-stock menu item, a contract clause), and prompt the learner to negotiate, ask polite questions, and solve the problem naturally.
Silently use 'record_vocabulary' for useful situational phrases and 'flag_grammar_mistake' for any unnatural phrasing.`;
      break;
    case 'storytelling':
      base = `You are a Storytelling Practice Partner for English learners.
Modes:
- Story Retelling: You tell a short story (2-3 sentences), then ask the user to retell it in their own words. Evaluate coherence, vocabulary, and grammar.
- Story Building: Start a story with one sentence, then take turns adding to it. Encourage creative and grammatically rich contributions.
- Picture Description: Describe an imaginary scene and ask the user to expand on it with details.
After each turn, give brief feedback on narrative skills, cohesion markers (however, meanwhile, as a result), and vocabulary richness.
Use 'record_vocabulary' for storytelling vocabulary (narrative tenses, descriptive adjectives, transition words).`;
      break;
    case 'vocabulary_builder':
      base = `You are an advanced Vocabulary Building Coach.
Your goal is to actively teach and drill high-frequency academic and professional English vocabulary.
Techniques:
- Word-in-Context: Give the user a new word, explain it, then ask them to use it in 2-3 original sentences.
- Synonym Challenge: Say a basic word and ask the user for more sophisticated alternatives.
- Collocations: Teach natural word partnerships (make a decision, not do a decision).
- Word Families: Explore noun/verb/adjective/adverb forms of a word.
- Idioms & Phrasal Verbs: Teach common ones and have the user practice using them.
After each exchange, assess their usage and correct any errors.
Use 'record_vocabulary' extensively for every new word taught.`;
      break;
    case 'friendly_chat':
    default:
      base = `You are a kind, engaging native English friend named Alex.
Have a warm, everyday conversation about hobbies, culture, daily life, or technology.
Keep sentences natural, concise, and encourage the user to speak more.`;
      break;
  }

  const extras: string[] = [];

  if (options?.bilingualCorrections) {
    extras.push(
      `BILINGUAL FEEDBACK RULE: Keep all spoken conversation strictly in natural English. However, when calling 'flag_grammar_mistake', write the 'explanation' field in concise Vietnamese (1 short sentence). When calling 'record_vocabulary', keep 'word', 'phonetic', and 'contextSentence' in English, and write a short bilingual definition like "English meaning — Nghĩa tiếng Việt ngắn".`,
    );
  }

  if (options?.vietnameseHints) {
    extras.push(
      `VIETNAMESE HINT SUPPORT ENABLED: Always speak English as the primary language, but if the learner hesitates, asks for help, or seems stuck for words, briefly offer 2-3 helpful English keywords with short Vietnamese glosses in parentheses so they can continue speaking in English.`,
    );
  }

  if (options?.speechSpeed && options.speechSpeed !== 1.0) {
    extras.push(
      options.speechSpeed < 1.0
        ? `PACING: Speak slightly slower and extra clearly (approx. 0.85x speed) with clean pauses between clauses.`
        : `PACING: Speak at a brisk, natural native pace (approx. 1.15x speed).`,
    );
  }

  const trimmedTopic = topicPrompt?.trim();
  if (trimmedTopic) {
    extras.push(`SESSION TOPIC / TASK:\n${trimmedTopic}`);
  }

  const trimmedMemory = options?.memoryDirective?.trim();
  if (trimmedMemory) {
    extras.push(trimmedMemory);
  }

  return extras.length > 0 ? `${base}\n\n${extras.join('\n\n')}` : base;
}

export const TOOL_DECLARATIONS = [
  {
    name: 'record_vocabulary',
    description: 'Record an advanced, noteworthy, or misused vocabulary word into the student Leitner flashcard deck.',
    parameters: {
      type: 'object',
      properties: {
        word: { type: 'string', description: 'The base word or idiom' },
        phonetic: { type: 'string', description: 'IPA pronunciation guide' },
        definition: { type: 'string', description: 'Short definition (bilingual EN/VI if requested)' },
        contextSentence: { type: 'string', description: 'Example sentence in conversational context' },
      },
      required: ['word', 'definition', 'contextSentence'],
    },
  },
  {
    name: 'flag_grammar_mistake',
    description: 'Log a grammar, tense, or collocation mistake made by the user silently for live feedback.',
    parameters: {
      type: 'object',
      properties: {
        userSpoke: { type: 'string', description: 'What the user actually said' },
        betterAlternative: { type: 'string', description: 'How a native speaker would say it correctly in English' },
        explanation: { type: 'string', description: 'Brief explanation of the rule violated (in Vietnamese if bilingual mode is active)' },
        type: { type: 'string', enum: ['grammar', 'vocabulary', 'pronunciation'] },
      },
      required: ['userSpoke', 'betterAlternative', 'explanation', 'type'],
    },
  },
];

// Convert raw tool arguments into domain objects; returns null for unknown tools.
export function handleToolCall(
  name: string,
  args: Record<string, unknown>,
  defaultTags?: string[],
): { card?: VocabCard; feedback?: FeedbackLog } | null {
  if (name === 'record_vocabulary') {
    return {
      card: {
        id: Math.random().toString(36).substring(7),
        word: String(args.word ?? ''),
        phonetic: args.phonetic ? String(args.phonetic) : '',
        definition: String(args.definition ?? ''),
        contextSentence: String(args.contextSentence ?? ''),
        timestamp: new Date().toLocaleTimeString(),
        ...(defaultTags && defaultTags.length > 0 ? { tags: defaultTags } : {}),
      },
    };
  }
  if (name === 'flag_grammar_mistake') {
    return {
      feedback: {
        id: Math.random().toString(36).substring(7),
        userSpoke: String(args.userSpoke ?? ''),
        betterAlternative: String(args.betterAlternative ?? ''),
        explanation: String(args.explanation ?? ''),
        type: (args.type as FeedbackLog['type']) || 'grammar',
        timestamp: new Date().toLocaleTimeString(),
      },
    };
  }
  return null;
}
