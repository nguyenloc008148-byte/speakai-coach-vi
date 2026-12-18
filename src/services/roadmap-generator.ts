import {
  CefrLevel,
  CoachRole,
  CoreSkillKey,
  DailyGoalMinutes,
  FocusGoalId,
  LearningRoadmap,
  PlacementReport,
  Provider,
  RecurringMistakeSummary,
  RoadmapDay,
  RoadmapDurationMonths,
  RoadmapPhase,
  RoadmapTask,
} from '../types';
import { cleanApiKey, isGoogleApiKey, normalizeBaseUrl } from './providers';

export interface RoadmapConfigInput {
  durationMonths: RoadmapDurationMonths;
  dailyMinutes: DailyGoalMinutes;
  focusGoals: FocusGoalId[];
  startCefr: CefrLevel;
  targetCefr: CefrLevel;
  placement?: PlacementReport | null;
  recurringMistakes?: RecurringMistakeSummary[];
}

const CEFR_ORDER: CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function suggestTargetCefr(start: CefrLevel, months: RoadmapDurationMonths): CefrLevel {
  const idx = CEFR_ORDER.indexOf(start);
  if (idx < 0) return 'B2';
  const step = months === 3 && idx <= 2 ? 2 : 1;
  return CEFR_ORDER[Math.min(CEFR_ORDER.length - 2, idx + step)];
}

export function rankPrioritySkills(
  placement?: PlacementReport | null,
  focusGoals: FocusGoalId[] = [],
  recurringMistakes: RecurringMistakeSummary[] = [],
): CoreSkillKey[] {
  const scores: Record<CoreSkillKey, number> = placement
    ? { ...placement.skills }
    : {
        pronunciation: 58,
        fluency: 56,
        grammar: 60,
        vocabulary: 62,
        speed: 64,
        coherence: 61,
      };

  // Penalize skills that appear in recurring mistakes or user's chosen focus goals so they sort first (lowest score = highest priority)
  for (const m of recurringMistakes) {
    if (m.category === 'pronunciation') scores.pronunciation -= 6 * Math.min(3, m.count);
    if (m.category === 'grammar') scores.grammar -= 6 * Math.min(3, m.count);
    if (m.category === 'vocabulary') scores.vocabulary -= 6 * Math.min(3, m.count);
    if (m.category === 'fluency') {
      scores.fluency -= 5 * Math.min(3, m.count);
      scores.speed -= 3 * Math.min(3, m.count);
    }
  }

  if (focusGoals.includes('pronunciation_fillers')) {
    scores.pronunciation -= 10;
    scores.fluency -= 8;
  }
  if (focusGoals.includes('job_interview') || focusGoals.includes('workplace')) {
    scores.coherence -= 7;
    scores.vocabulary -= 5;
  }
  if (focusGoals.includes('ielts')) {
    scores.coherence -= 6;
    scores.grammar -= 6;
  }

  return (Object.keys(scores) as CoreSkillKey[]).sort((a, b) => scores[a] - scores[b]);
}

function buildPhases(months: RoadmapDurationMonths): RoadmapPhase[] {
  if (months === 1) {
    return [
      {
        phaseIndex: 1,
        titleVi: 'Tuần 1–2: Khơi thông phản xạ & Sửa lỗi cốt lõi',
        titleEn: 'Weeks 1–2: Reflexes & Core Error Fixes',
        goalVi: 'Giảm ngập ngừng, chỉnh âm đuôi/trọng âm và sửa Top 3 lỗi lặp lại.',
        goalEn: 'Reduce hesitation, refine rhythm, and fix your top 3 recurring errors.',
        startWeek: 1,
        endWeek: 2,
      },
      {
        phaseIndex: 2,
        titleVi: 'Tuần 3–4: Ứng dụng thực chiến & Đánh giá lại',
        titleEn: 'Weeks 3–4: Real-World Fluency & Re-assessment',
        goalVi: 'Luyện hội thoại theo mục tiêu chính, tự phân tích bài nói và kiểm tra tiến bộ cuối tháng.',
        goalEn: 'Practice goal-aligned conversations, analyze speeches, and measure final progress.',
        startWeek: 3,
        endWeek: 4,
      },
    ];
  }

  if (months === 2) {
    return [
      {
        phaseIndex: 1,
        titleVi: 'Tháng 1 (Tuần 1–4): Nền tảng phát âm, nhịp điệu & giảm từ đệm',
        titleEn: 'Month 1 (Weeks 1–4): Pronunciation, Rhythm & Fewer Fillers',
        goalVi: 'Ổn định tốc độ 110–145 WPM, sửa lỗi ngữ pháp cơ bản và tạo thói quen nói hàng ngày.',
        goalEn: 'Stabilize 110–145 WPM pace, fix frequent grammar slips, and build a daily habit.',
        startWeek: 1,
        endWeek: 4,
      },
      {
        phaseIndex: 2,
        titleVi: 'Tháng 2 (Tuần 5–8): Phản xạ chuyên sâu & Đánh giá cuối kỳ',
        titleEn: 'Month 2 (Weeks 5–8): Professional Fluency & Final Re-test',
        goalVi: 'Mở rộng từ vựng chuyên ngành, trả lời mạch lạc theo STAR/PREP và đo tiến bộ tuần 8.',
        goalEn: 'Expand domain vocabulary, structure answers with STAR/PREP, and re-assess in Week 8.',
        startWeek: 5,
        endWeek: 8,
      },
    ];
  }

  return [
    {
      phaseIndex: 1,
      titleVi: 'Tháng 1 (Tuần 1–4): Nền tảng, phát âm & giảm ngập ngừng',
      titleEn: 'Month 1 (Weeks 1–4): Foundations, Pronunciation & Hesitation Control',
      goalVi: 'Chuẩn hóa phát âm, giảm từ đệm (um/uh/like) và xây phản xạ câu hoàn chỉnh.',
      goalEn: 'Sharpen pronunciation, cut filler words, and build complete-sentence reflexes.',
      startWeek: 1,
      endWeek: 4,
    },
    {
      phaseIndex: 2,
      titleVi: 'Tháng 2 (Tuần 5–8): Phản xạ công việc, từ vựng & cấu trúc câu',
      titleEn: 'Month 2 (Weeks 5–8): Workplace Reflexes, Vocabulary & Grammar Range',
      goalVi: 'Tăng vốn từ chủ động, dùng từ nối mạch lạc và làm chủ các tình huống thực tế.',
      goalEn: 'Grow active vocabulary, connect ideas smoothly, and handle practical scenarios.',
      startWeek: 5,
      endWeek: 8,
    },
    {
      phaseIndex: 3,
      titleVi: 'Tháng 3 (Tuần 9–12): Trình bày mạch lạc, phỏng vấn/tranh luận & Tổng kết',
      titleEn: 'Month 3 (Weeks 9–12): Executive Delivery, Interviews & Final Assessment',
      goalVi: 'Tự tin thuyết trình, phỏng vấn STAR/IELTS, phản biện tự nhiên và đánh giá cuối lộ trình.',
      goalEn: 'Deliver structured pitches, ace STAR/IELTS interviews, and complete final re-assessment.',
      startWeek: 9,
      endWeek: 12,
    },
  ];
}

interface RoleScenario {
  role: CoachRole;
  topicId?: string;
  titleVi: string;
  titleEn: string;
  descVi: string;
  descEn: string;
  skills: CoreSkillKey[];
}

function getGoalScenarios(focusGoals: FocusGoalId[], phaseIndex: number): RoleScenario[] {
  const list: RoleScenario[] = [];

  if (focusGoals.includes('job_interview')) {
    list.push(
      {
        role: 'job_interview',
        topicId: 'job_custom_jd',
        titleVi: 'Phỏng vấn theo JD & STAR',
        titleEn: 'Custom JD & STAR Interview',
        descVi: 'Trả lời 3–4 câu phỏng vấn thực tế theo công thức Situation–Task–Action–Result.',
        descEn: 'Answer 3–4 realistic interview questions using the STAR framework.',
        skills: ['coherence', 'vocabulary', 'fluency'],
      },
      {
        role: 'job_interview',
        topicId: 'job_behavioral_star',
        titleVi: 'Xử lý tình huống & Dẫn dắt (STAR)',
        titleEn: 'Behavioral Leadership Drill',
        descVi: 'Luyện kể câu chuyện xử lý deadline gấp và mâu thuẫn nhóm.',
        descEn: 'Practice describing tight deadlines and team conflict resolution.',
        skills: ['coherence', 'grammar'],
      },
    );
  }

  if (focusGoals.includes('workplace')) {
    list.push(
      {
        role: 'workplace_comm',
        topicId: 'wp_standup_progress',
        titleVi: 'Họp Daily Stand-up & Báo cáo số liệu',
        titleEn: 'Daily Stand-up & Metrics Update',
        descVi: 'Trình bày tiến độ ngắn gọn, rõ ràng và nêu blocker bằng tiếng Anh công sở.',
        descEn: 'Give concise progress updates, key numbers, and blockers.',
        skills: ['fluency', 'vocabulary', 'speed'],
      },
      {
        role: 'workplace_comm',
        topicId: phaseIndex >= 2 ? 'wp_polite_disagree' : 'wp_mini_pitch',
        titleVi: phaseIndex >= 2 ? 'Phản biện lịch sự & Thương lượng' : 'Mini Pitch 1–2 phút',
        titleEn: phaseIndex >= 2 ? 'Polite Disagreement & Pushback' : '1–2 Minute Mini Pitch',
        descVi: 'Trình bày quan điểm thuyết phục, giữ giọng điệu chuyên nghiệp.',
        descEn: 'Present ideas persuasively with a professional tone.',
        skills: ['coherence', 'vocabulary'],
      },
    );
  }

  if (focusGoals.includes('ielts')) {
    list.push(
      {
        role: 'ielts_examiner',
        topicId: phaseIndex === 1 ? 'p1_work_studies' : 'p2_memorable_journey',
        titleVi: phaseIndex === 1 ? 'IELTS Speaking Part 1' : 'IELTS Cue Card Part 2–3',
        titleEn: phaseIndex === 1 ? 'IELTS Speaking Part 1' : 'IELTS Cue Card Part 2–3',
        descVi: 'Luyện trả lời có chiều sâu, mở rộng ý và dùng từ nối học thuật.',
        descEn: 'Practice extended answers with natural discourse markers.',
        skills: ['coherence', 'grammar', 'vocabulary'],
      },
    );
  }

  if (focusGoals.includes('pronunciation_fillers')) {
    list.push({
      role: 'pronunciation_drill',
      topicId: 'free',
      titleVi: 'Luyện phát âm, nối âm & bỏ từ đệm',
      titleEn: 'Pronunciation & Filler-Free Drill',
      descVi: 'Tập trung âm đuôi, trọng âm từ và dừng nghỉ 1 giây thay cho "um/uh".',
      descEn: 'Focus on final consonants, word stress, and silent pauses instead of fillers.',
      skills: ['pronunciation', 'fluency', 'speed'],
    });
  }

  if (focusGoals.includes('daily_comm') || list.length === 0) {
    list.push(
      {
        role: 'friendly_chat',
        topicId: 'free',
        titleVi: 'Hội thoại đời sống tự nhiên',
        titleEn: 'Natural Everyday Conversation',
        descVi: 'Trò chuyện thoải mái về chủ đề quen thuộc để tăng phản xạ không cần dịch nhẩm.',
        descEn: 'Chat naturally about everyday topics to think directly in English.',
        skills: ['fluency', 'speed'],
      },
      {
        role: 'roleplay_scenario',
        topicId: 'free',
        titleVi: 'Nhập vai tình huống thực tế',
        titleEn: 'Real-Life Scenario Roleplay',
        descVi: 'Thực hành giao tiếp trong các tình huống du lịch, quán cà phê, gặp gỡ đối tác.',
        descEn: 'Practice realistic travel, cafe, and networking dialogues.',
        skills: ['fluency', 'vocabulary'],
      },
    );
  }

  if (phaseIndex >= 3) {
    list.push({
      role: 'debate_partner',
      topicId: 'free',
      titleVi: 'Tranh luận & Bảo vệ quan điểm',
      titleEn: 'Structured Opinion & Debate',
      descVi: 'Nâng phản xạ B2–C1 với câu hỏi phản biện nhẹ và lập luận đa chiều.',
      descEn: 'Push toward B2–C1 with structured counter-arguments.',
      skills: ['coherence', 'grammar', 'vocabulary'],
    });
  }

  return list;
}

const SKILL_LABEL_VI: Record<CoreSkillKey, string> = {
  pronunciation: 'Phát âm',
  fluency: 'Độ trôi chảy',
  grammar: 'Ngữ pháp',
  vocabulary: 'Từ vựng',
  speed: 'Tốc độ nói',
  coherence: 'Mạch lạc',
};

const SKILL_LABEL_EN: Record<CoreSkillKey, string> = {
  pronunciation: 'Pronunciation',
  fluency: 'Fluency',
  grammar: 'Grammar',
  vocabulary: 'Vocabulary',
  speed: 'Pace',
  coherence: 'Coherence',
};

function splitMinutes(total: DailyGoalMinutes): [number, number, number] {
  if (total === 10) return [2, 5, 3];
  if (total === 15) return [3, 8, 4];
  if (total === 20) return [4, 11, 5];
  return [5, 17, 8];
}

/**
 * Deterministically builds a complete 1-month (4w), 2-month (8w), or 3-month (12w)
 * personalized roadmap so it works 100% offline / even when API quota is exhausted.
 */
export function generateLearningRoadmap(input: RoadmapConfigInput): LearningRoadmap {
  const totalWeeks = input.durationMonths * 4;
  const totalDays = totalWeeks * 7;
  const focusGoals: FocusGoalId[] =
    input.focusGoals.length > 0 ? input.focusGoals : ['daily_comm', 'workplace'];
  const prioritySkills = rankPrioritySkills(input.placement, focusGoals, input.recurringMistakes);
  const topWeaknessSkill = prioritySkills[0] || 'fluency';
  const secondWeaknessSkill = prioritySkills[1] || 'pronunciation';
  const phases = buildPhases(input.durationMonths);
  const [warmupMin, mainMin, reviewMin] = splitMinutes(input.dailyMinutes);

  const adaptiveFocusNotes: string[] = [];
  if (input.placement?.topWeaknesses?.length) {
    for (const w of input.placement.topWeaknesses.slice(0, 3)) {
      adaptiveFocusNotes.push(`${w.title}: ${w.betterVersion}`);
    }
  }
  if (input.recurringMistakes?.length) {
    for (const m of input.recurringMistakes.slice(0, 3)) {
      if (!adaptiveFocusNotes.some((n) => n.includes(m.pattern))) {
        adaptiveFocusNotes.push(m.pattern);
      }
    }
  }

  const days: RoadmapDay[] = [];

  for (let d = 1; d <= totalDays; d++) {
    const weekNumber = Math.ceil(d / 7);
    const dayOfWeek = ((d - 1) % 7) + 1;
    const phase =
      phases.find((p) => weekNumber >= p.startWeek && weekNumber <= p.endWeek) || phases[phases.length - 1];
    const scenarios = getGoalScenarios(focusGoals, phase.phaseIndex);
    const scenario = scenarios[(d - 1) % scenarios.length];

    const isWeeklyReview = dayOfWeek === 7;
    const isMilestoneWeek =
      (weekNumber === 4 || weekNumber === 8 || weekNumber === 12) && weekNumber <= totalWeeks;
    const isMilestoneReassessment = isWeeklyReview && isMilestoneWeek;

    const tasks: RoadmapTask[] = [];

    if (isMilestoneReassessment) {
      tasks.push(
        {
          id: `d${d}_t1`,
          titleVi: `Kiểm tra đánh giá lại mốc Tuần ${weekNumber}`,
          titleEn: `Week ${weekNumber} Re-assessment Test`,
          descriptionVi: 'Làm bài test 4 phút để so sánh điểm 6 kỹ năng & CEFR trước – sau.',
          descriptionEn: 'Take the 4-minute re-test to compare your 6 skills and CEFR before vs. after.',
          minutes: Math.max(4, Math.round(input.dailyMinutes * 0.4)),
          action: 'reassessment',
          skillTags: ['pronunciation', 'fluency', 'grammar', 'vocabulary', 'speed', 'coherence'],
          completed: false,
        },
        {
          id: `d${d}_t2`,
          titleVi: 'Tự thu âm tổng kết tiến bộ (1–2 phút)',
          titleEn: '1–2 Min Progress Speech Check',
          descriptionVi: 'Nói tự do 1–2 phút trong tab Phân tích để đo WPM và mật độ từ đệm.',
          descriptionEn: 'Record a 1–2 min free speech in Analyzer to check WPM and filler density.',
          minutes: Math.max(3, Math.round(input.dailyMinutes * 0.3)),
          action: 'speech_analyzer',
          skillTags: ['fluency', 'speed'],
          completed: false,
        },
        {
          id: `d${d}_t3`,
          titleVi: 'Ôn lại Flashcard & Lỗi hay mắc',
          titleEn: 'Review Flashcards & Recurring Mistakes',
          descriptionVi: 'Củng cố các mẫu câu tự nhiên đã tích lũy trong tháng qua.',
          descriptionEn: 'Consolidate natural phrases saved over the past month.',
          minutes: Math.max(3, Math.round(input.dailyMinutes * 0.3)),
          action: 'flashcards',
          skillTags: ['vocabulary', 'grammar'],
          completed: false,
        },
      );
    } else if (isWeeklyReview) {
      tasks.push(
        {
          id: `d${d}_t1`,
          titleVi: `Tổng kết Tuần ${weekNumber}: Tự phân tích bài nói 2 phút`,
          titleEn: `Week ${weekNumber} Review: 2-Min Speech Analysis`,
          descriptionVi: 'Thu âm 1–2 phút tổng hợp chủ đề tuần này để xem WPM và lỗi lặp lại.',
          descriptionEn: 'Record a 1–2 min recap in Speech Analyzer to inspect WPM and recurring slips.',
          minutes: Math.max(4, warmupMin + 2),
          action: 'speech_analyzer',
          skillTags: [topWeaknessSkill, 'fluency', 'speed'],
          completed: false,
        },
        {
          id: `d${d}_t2`,
          titleVi: 'Ôn tập Flashcard & Nói lại câu sai trong tuần',
          titleEn: 'Weekly Flashcards & Retry Drill',
          descriptionVi: 'Đọc to 5–8 cụm từ đã lưu và kiểm tra tiến độ 6 kỹ năng.',
          descriptionEn: 'Speak aloud 5–8 saved phrases and review your 6-skill progress.',
          minutes: Math.max(4, mainMin - 2),
          action: 'flashcards',
          skillTags: ['vocabulary', 'grammar'],
          completed: false,
        },
      );
    } else {
      const focusSkill = dayOfWeek % 2 === 1 ? topWeaknessSkill : secondWeaknessSkill;
      const warmupAction: RoadmapTask['action'] =
        focusSkill === 'pronunciation' || dayOfWeek % 2 === 1 ? 'shadowing' : 'pronunciation';

      tasks.push(
        {
          id: `d${d}_t1`,
          titleVi:
            warmupAction === 'shadowing'
              ? `Khởi động Shadowing (${warmupMin} phút)`
              : `Khởi động Phát âm & Ngữ điệu (${warmupMin} phút)`,
          titleEn:
            warmupAction === 'shadowing'
              ? `Shadowing Warm-up (${warmupMin} min)`
              : `Pronunciation & Rhythm Warm-up (${warmupMin} min)`,
          descriptionVi: `Làm nóng cơ miệng, luyện nhịp điệu và cải thiện ${SKILL_LABEL_VI[focusSkill]}.`,
          descriptionEn: `Warm up articulation, rhythm, and boost ${SKILL_LABEL_EN[focusSkill]}.`,
          minutes: warmupMin,
          action: warmupAction,
          role: warmupAction === 'shadowing' ? 'shadowing_coach' : 'pronunciation_drill',
          skillTags: ['pronunciation', 'speed'],
          completed: false,
        },
        {
          id: `d${d}_t2`,
          titleVi: `${scenario.titleVi} (${mainMin} phút)`,
          titleEn: `${scenario.titleEn} (${mainMin} min)`,
          descriptionVi: `${scenario.descVi} Ưu tiên sửa: ${SKILL_LABEL_VI[focusSkill]}.`,
          descriptionEn: `${scenario.descEn} Focus priority: ${SKILL_LABEL_EN[focusSkill]}.`,
          minutes: mainMin,
          action: 'voice_session',
          role: scenario.role,
          topicId: scenario.topicId,
          skillTags: Array.from(new Set([focusSkill, ...scenario.skills])).slice(0, 3),
          completed: false,
        },
        {
          id: `d${d}_t3`,
          titleVi:
            dayOfWeek === 3 || dayOfWeek === 6
              ? `Phân tích bài nói ngắn (${reviewMin} phút)`
              : `Ôn Flashcard & Retry Drill (${reviewMin} phút)`,
          titleEn:
            dayOfWeek === 3 || dayOfWeek === 6
              ? `Quick Speech Analyzer (${reviewMin} min)`
              : `Flashcards & Retry Drill (${reviewMin} min)`,
          descriptionVi:
            dayOfWeek === 3 || dayOfWeek === 6
              ? 'Thu âm 1 phút nói tự do để kiểm tra từ đệm và câu diễn đạt tự nhiên hơn.'
              : 'Ôn lại 5 từ vựng đã lưu và nói lại các câu AI vừa sửa cho mượt phản xạ.',
          descriptionEn:
            dayOfWeek === 3 || dayOfWeek === 6
              ? 'Record a 1-min speech check to spot fillers and get natural rewrites.'
              : 'Review 5 saved flashcards and retry corrected sentences aloud.',
          minutes: reviewMin,
          action: dayOfWeek === 3 || dayOfWeek === 6 ? 'speech_analyzer' : 'flashcards',
          skillTags: dayOfWeek === 3 || dayOfWeek === 6 ? ['fluency', 'coherence'] : ['vocabulary', 'grammar'],
          completed: false,
        },
      );
    }

    const themeSkill = dayOfWeek % 2 === 1 ? topWeaknessSkill : secondWeaknessSkill;
    days.push({
      dayNumber: d,
      weekNumber,
      dayOfWeek,
      themeVi: isMilestoneReassessment
        ? `Đánh giá mốc Tuần ${weekNumber} (So sánh trước – sau)`
        : isWeeklyReview
          ? `Tổng kết Tuần ${weekNumber}`
          : `Trọng tâm ${SKILL_LABEL_VI[themeSkill]} • ${scenario.titleVi}`,
      themeEn: isMilestoneReassessment
        ? `Week ${weekNumber} Milestone Re-assessment`
        : isWeeklyReview
          ? `Week ${weekNumber} Review`
          : `Focus: ${SKILL_LABEL_EN[themeSkill]} • ${scenario.titleEn}`,
      isWeeklyReview,
      isMilestoneReassessment,
      tasks,
    });
  }

  const nowIso = new Date().toISOString();
  return {
    id: `rm_${Date.now().toString(36)}`,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
    durationMonths: input.durationMonths,
    totalWeeks,
    dailyMinutes: input.dailyMinutes,
    focusGoals,
    startCefr: input.startCefr,
    targetCefr: input.targetCefr,
    prioritySkills,
    adaptiveFocusNotes: adaptiveFocusNotes.slice(0, 5),
    phases,
    days,
    aiRefined: false,
  };
}

/**
 * Finds the active current day in the roadmap (first day with incomplete tasks, or Day 1 / last day).
 */
export function getActiveRoadmapDay(roadmap: LearningRoadmap): RoadmapDay {
  const firstIncomplete = roadmap.days.find((d) => d.tasks.some((t) => !t.completed));
  return firstIncomplete || roadmap.days[roadmap.days.length - 1];
}

/**
 * Computes overall roadmap completion progress.
 */
export function getRoadmapCompletionStats(roadmap: LearningRoadmap): {
  completedTasks: number;
  totalTasks: number;
  completedDays: number;
  totalDays: number;
  percent: number;
} {
  let completedTasks = 0;
  let totalTasks = 0;
  let completedDays = 0;
  for (const day of roadmap.days) {
    const dayTotal = day.tasks.length;
    const dayDone = day.tasks.filter((t) => t.completed).length;
    totalTasks += dayTotal;
    completedTasks += dayDone;
    if (dayTotal > 0 && dayDone === dayTotal) completedDays += 1;
  }
  const percent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
  return { completedTasks, totalTasks, completedDays, totalDays: roadmap.days.length, percent };
}

/**
 * Toggles or marks a specific roadmap task completed.
 */
export function markRoadmapTaskCompleted(
  roadmap: LearningRoadmap,
  dayNumber: number,
  taskId: string,
  completed = true,
): LearningRoadmap {
  const nowIso = new Date().toISOString();
  return {
    ...roadmap,
    updatedAtIso: nowIso,
    days: roadmap.days.map((day) => {
      if (day.dayNumber !== dayNumber) return day;
      return {
        ...day,
        tasks: day.tasks.map((task) =>
          task.id === taskId
            ? { ...task, completed, completedAtIso: completed ? nowIso : undefined }
            : task,
        ),
      };
    }),
  };
}

/**
 * Adaptive update after a speaking session or speech analysis finishes:
 * - Auto-marks the matching incomplete task in the active day as completed.
 * - Injects recurring mistake focus notes into upcoming days so next sessions prioritize them.
 */
export function adaptRoadmapAfterActivity(
  roadmap: LearningRoadmap,
  activity: {
    action: RoadmapTask['action'];
    role?: CoachRole;
    newMistakeNotes?: string[];
  },
): LearningRoadmap {
  const activeDay = getActiveRoadmapDay(roadmap);
  const nowIso = new Date().toISOString();

  // Find first matching incomplete task on the active day
  let matchedTaskId: string | null = null;
  for (const task of activeDay.tasks) {
    if (task.completed) continue;
    if (task.action === activity.action) {
      matchedTaskId = task.id;
      break;
    }
    if (
      activity.action === 'voice_session' &&
      (task.action === 'shadowing' || task.action === 'pronunciation') &&
      activity.role === task.role
    ) {
      matchedTaskId = task.id;
      break;
    }
  }

  // Fallback: if user finished any voice session and there is an incomplete voice_session task today
  if (!matchedTaskId && activity.action === 'voice_session') {
    const anyVoice = activeDay.tasks.find((t) => !t.completed && t.action === 'voice_session');
    if (anyVoice) matchedTaskId = anyVoice.id;
  }

  const incomingNotes = (activity.newMistakeNotes || []).map((n) => n.trim()).filter(Boolean);
  const mergedNotes = Array.from(new Set([...incomingNotes, ...roadmap.adaptiveFocusNotes])).slice(0, 6);

  const nextDays = roadmap.days.map((day) => {
    if (day.dayNumber === activeDay.dayNumber && matchedTaskId) {
      return {
        ...day,
        tasks: day.tasks.map((t) =>
          t.id === matchedTaskId ? { ...t, completed: true, completedAtIso: nowIso } : t,
        ),
      };
    }
    // Adapt next 2 upcoming days with the top recurring mistake note
    if (
      incomingNotes.length > 0 &&
      day.dayNumber > activeDay.dayNumber &&
      day.dayNumber <= activeDay.dayNumber + 2 &&
      !day.isWeeklyReview
    ) {
      const topNote = incomingNotes[0].slice(0, 80);
      return {
        ...day,
        tasks: day.tasks.map((t) =>
          t.action === 'voice_session' && !t.descriptionVi.includes(topNote)
            ? {
                ...t,
                descriptionVi: `${t.descriptionVi} (Tự thích ứng: chú ý lỗi "${topNote}")`,
              }
            : t,
        ),
      };
    }
    return day;
  });

  return {
    ...roadmap,
    updatedAtIso: nowIso,
    adaptiveFocusNotes: mergedNotes,
    days: nextDays,
  };
}

/**
 * Optional AI refinement of the first 7 days' themes & coaching tips using the user's configured provider.
 * Always falls back cleanly to the deterministic roadmap on error/429.
 */
export async function refineRoadmapWithAI(
  roadmap: LearningRoadmap,
  provider: Provider | null,
  placement?: PlacementReport | null,
): Promise<LearningRoadmap> {
  if (!provider || provider.keys.length === 0) return roadmap;

  const weaknesses =
    placement?.topWeaknesses.map((w) => `- ${w.title}: "${w.userQuote}" -> "${w.betterVersion}"`).join('\n') ||
    roadmap.adaptiveFocusNotes.join('\n') ||
    'General speaking fluency and natural phrasing';

  const prompt = `You are a senior English Speaking Coach. Personalize the first 7 days of this ${roadmap.durationMonths}-month (${roadmap.dailyMinutes} min/day) roadmap from ${roadmap.startCefr} to ${roadmap.targetCefr}.
Learner goals: ${roadmap.focusGoals.join(', ')}.
Top weaknesses to fix:
${weaknesses}

Return ONLY valid JSON:
{"days": [{"dayNumber": 1, "themeVi": "short Vietnamese theme (max 60 chars)", "themeEn": "short English theme", "tipVi": "1 concise Vietnamese coaching focus tip (max 110 chars)"}]}
Include dayNumber 1 through 7.`;

  const key = cleanApiKey(provider.keys[provider.keyIndex % provider.keys.length] || provider.keys[0]);
  const model = provider.reportModel?.trim() || provider.model;
  const safeModel =
    model.includes('native-audio') || /^gemini-(2\.0-flash|2\.5-flash)$/i.test(model)
      ? 'gemini-3.5-flash-lite'
      : model;
  const useGemini =
    provider.kind === 'gemini-live' ||
    /generativelanguage\.googleapis\.com|aiplatform\.googleapis\.com/i.test(normalizeBaseUrl(provider.baseUrl)) ||
    isGoogleApiKey(key);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25000);
  try {
    let rawText = '';
    if (useGemini) {
      const base = normalizeBaseUrl(provider.baseUrl) || 'https://generativelanguage.googleapis.com';
      const url = `${base}/v1beta/models/${safeModel}:generateContent?key=${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) return roadmap;
      const data = await res.json();
      rawText =
        data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('') || '';
    } else {
      const base = normalizeBaseUrl(provider.baseUrl) || 'https://api.openai.com/v1';
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: safeModel,
          temperature: 0.3,
          messages: [
            { role: 'system', content: 'Return ONLY valid JSON.' },
            { role: 'user', content: prompt },
          ],
        }),
        signal: ctrl.signal,
      });
      if (!res.ok) return roadmap;
      const data = await res.json();
      rawText = data?.choices?.[0]?.message?.content || '';
    }

    const cleaned = rawText.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '').trim();
    const parsed = JSON.parse(cleaned);
    if (!Array.isArray(parsed.days)) return roadmap;

    const patchMap = new Map<number, { themeVi?: string; themeEn?: string; tipVi?: string }>();
    for (const item of parsed.days) {
      if (typeof item?.dayNumber === 'number') {
        patchMap.set(item.dayNumber, item);
      }
    }

    return {
      ...roadmap,
      aiRefined: true,
      updatedAtIso: new Date().toISOString(),
      days: roadmap.days.map((d) => {
        const patch = patchMap.get(d.dayNumber);
        if (!patch) return d;
        return {
          ...d,
          themeVi: patch.themeVi ? String(patch.themeVi).slice(0, 90) : d.themeVi,
          themeEn: patch.themeEn ? String(patch.themeEn).slice(0, 90) : d.themeEn,
          tasks: d.tasks.map((task, idx) =>
            idx === 1 && patch.tipVi
              ? { ...task, descriptionVi: String(patch.tipVi).slice(0, 160) }
              : task,
          ),
        };
      }),
    };
  } catch {
    return roadmap;
  } finally {
    clearTimeout(timer);
  }
}
