import { CoachRole, InterviewConfig, InterviewType, TargetLevel, SpeechSpeed } from '../types';

export const INTERVIEW_CONFIG_STORAGE_KEY = 'speakai_interview_config';

export interface InterviewPreset {
  id: string;
  labelVi: string;
  labelEn: string;
  badge: string;
  config: Omit<InterviewConfig, 'presetId'>;
}

export const INTERVIEW_PRESETS: InterviewPreset[] = [
  {
    id: 'marketing-ads',
    labelVi: 'Marketing / Digital Ads',
    labelEn: 'Marketing / Digital Ads',
    badge: 'Performance & Brand',
    config: {
      position: 'Digital Marketing / Performance Ads Specialist',
      jobDescription:
        'Plan and optimize paid campaigns across Meta, Google Ads, and TikTok. Analyze ROAS, CPA, CTR, and conversion funnels. Collaborate with creative and sales teams to scale lead generation and report weekly KPIs.',
      experienceSummary:
        'Managed monthly ad budgets, ran A/B tests on creatives and landing pages, improved ROAS and lowered cost per lead.',
      interviewType: 'behavioral_star',
      targetLevel: 'B2',
      speechSpeed: 1.0,
    },
  },
  {
    id: 'account-executive',
    labelVi: 'Account Executive',
    labelEn: 'Account Executive (B2B / Agency)',
    badge: 'Client & Revenue',
    config: {
      position: 'Account Executive',
      jobDescription:
        'Manage end-to-end B2B client lifecycle: discovery calls, proposal pitching, objection handling, contract negotiation, and quarterly business reviews (QBR). Achieve revenue targets and maintain high client retention.',
      experienceSummary:
        'Built strong client relationships, handled tough timelines and scope changes, consistently hit quarterly quota.',
      interviewType: 'behavioral_star',
      targetLevel: 'B2',
      speechSpeed: 1.0,
    },
  },
  {
    id: 'market-research-strategy',
    labelVi: 'Market Research / Business Strategy',
    labelEn: 'Market Research / Business Strategy',
    badge: 'Insights & Analytics',
    config: {
      position: 'Market Research & Business Strategy Analyst',
      jobDescription:
        'Conduct qualitative and quantitative market research, competitor benchmarking, customer segmentation, and pricing analysis. Synthesize data into executive decks and actionable growth recommendations.',
      experienceSummary:
        'Designed surveys, analyzed market trends, presented clear strategic recommendations to senior stakeholders.',
      interviewType: 'technical_domain',
      targetLevel: 'B2',
      speechSpeed: 1.0,
    },
  },
  {
    id: 'office-generalist',
    labelVi: 'Nhân viên văn phòng / Đa ngành',
    labelEn: 'Office Professional / Generalist',
    badge: 'Operations & Admin',
    config: {
      position: 'Operations / Project Coordinator',
      jobDescription:
        'Coordinate cross-functional tasks, track project timelines, prepare weekly status reports, communicate with internal teams and external vendors, and solve day-to-day operational bottlenecks.',
      experienceSummary:
        'Organized, detail-oriented, strong teamwork and time-management skills under tight deadlines.',
      interviewType: 'hr_screening',
      targetLevel: 'B1',
      speechSpeed: 0.85,
    },
  },
];

export const DEFAULT_INTERVIEW_CONFIG: InterviewConfig = {
  ...INTERVIEW_PRESETS[0].config,
  presetId: INTERVIEW_PRESETS[0].id,
};

export function loadInterviewConfig(): InterviewConfig {
  try {
    const raw = localStorage.getItem(INTERVIEW_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_INTERVIEW_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      position: typeof parsed.position === 'string' ? parsed.position : DEFAULT_INTERVIEW_CONFIG.position,
      jobDescription:
        typeof parsed.jobDescription === 'string' ? parsed.jobDescription : DEFAULT_INTERVIEW_CONFIG.jobDescription,
      experienceSummary:
        typeof parsed.experienceSummary === 'string'
          ? parsed.experienceSummary
          : DEFAULT_INTERVIEW_CONFIG.experienceSummary,
      interviewType: (['hr_screening', 'technical_domain', 'behavioral_star'] as InterviewType[]).includes(
        parsed.interviewType,
      )
        ? parsed.interviewType
        : 'behavioral_star',
      targetLevel: (['B1', 'B2', 'C1'] as TargetLevel[]).includes(parsed.targetLevel) ? parsed.targetLevel : 'B2',
      speechSpeed: ([0.85, 1.0, 1.15] as SpeechSpeed[]).includes(parsed.speechSpeed) ? parsed.speechSpeed : 1.0,
      presetId: typeof parsed.presetId === 'string' ? parsed.presetId : undefined,
    };
  } catch {
    return DEFAULT_INTERVIEW_CONFIG;
  }
}

export function saveInterviewConfig(config: InterviewConfig): void {
  try {
    localStorage.setItem(INTERVIEW_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function buildInterviewPrompt(config: InterviewConfig): string {
  const typeLabel: Record<InterviewType, string> = {
    hr_screening: 'HR First-Round Screening (motivation, background, salary/culture fit, clear communication)',
    technical_domain: 'Domain / Functional Deep-Dive (role-specific frameworks, case questions, problem solving)',
    behavioral_star: 'Behavioral Interview using the STAR method (Situation, Task, Action, Result)',
  };

  const paceNote =
    config.speechSpeed <= 0.9
      ? 'Speak slowly, clearly, and articulate each phrase so a learner can follow comfortably.'
      : config.speechSpeed >= 1.1
      ? 'Speak at a brisk, natural executive interview pace.'
      : 'Speak at a natural, clear professional interview pace.';

  const parts = [
    `CUSTOM JOB INTERVIEW BRIEF:`,
    `- Target Role: ${config.position.trim() || 'General Professional Role'}`,
    `- Interview Round: ${typeLabel[config.interviewType]}`,
    `- Candidate Target English Level: CEFR ${config.targetLevel} (calibrate question complexity and follow-ups accordingly)`,
    `- Speaking Pace: ${paceNote}`,
  ];

  if (config.jobDescription.trim()) {
    parts.push(`- Job Description (JD):\n${config.jobDescription.trim().slice(0, 1500)}`);
  }
  if (config.experienceSummary.trim()) {
    parts.push(`- Candidate Background / Strengths:\n${config.experienceSummary.trim().slice(0, 800)}`);
  }

  parts.push(
    `INSTRUCTIONS: Ask one focused, realistic interview question at a time based on the JD and role. After the candidate answers, ask a sharp follow-up (e.g. asking for metrics, actions taken, or trade-offs) before moving to the next question. Keep your turns concise (2-3 sentences).`,
  );

  return parts.join('\n');
}

export interface QuickHintKeyword {
  en: string;
  vi: string;
}

export interface QuickHintPack {
  titleVi: string;
  titleEn: string;
  starBulletsVi: string[];
  starBulletsEn: string[];
  keywords: QuickHintKeyword[];
  starterEn: string;
}

export function getQuickHints(
  role: CoachRole,
  topicId: string,
  interviewConfig?: InterviewConfig,
): QuickHintPack {
  if (role === 'job_interview') {
    const pos = (interviewConfig?.position || '').toLowerCase();
    if (/marketing|ads|growth|brand|social/i.test(pos)) {
      return {
        titleVi: 'Sườn trả lời STAR — Marketing / Digital Ads',
        titleEn: 'STAR Answer Outline — Marketing / Digital Ads',
        starBulletsVi: [
          'S/T (Bối cảnh): Nêu mục tiêu chiến dịch (leads, ROAS, CPA) và ngân sách hoặc thách thức ban đầu.',
          'A (Hành động): Bạn đã test creative, tối ưu đối tượng (targeting) hay chỉnh landing page ra sao?',
          'R (Kết quả): Chốt bằng 1 con số cụ thể (tăng CTR %, giảm CPA %, tăng ROAS).',
        ],
        starBulletsEn: [
          'S/T: State the campaign goal (leads, ROAS, CPA) and initial bottleneck.',
          'A: Explain your A/B tests, audience segmentation, or creative optimization.',
          'R: Close with a measurable metric (CTR lift, CPA drop, or ROAS gain).',
        ],
        keywords: [
          { en: 'conversion funnel', vi: 'phễu chuyển đổi' },
          { en: 'optimize ad spend', vi: 'tối ưu ngân sách quảng cáo' },
          { en: 'A/B testing', vi: 'thử nghiệm A/B' },
          { en: 'lower CPA by X%', vi: 'giảm chi phí mỗi đơn X%' },
          { en: 'target audience', vi: 'khách hàng mục tiêu' },
        ],
        starterEn: 'In my previous campaign, our main goal was to improve ROAS while keeping CPA under control...',
      };
    }
    if (/account|sales|client|bd|business dev/i.test(pos)) {
      return {
        titleVi: 'Sườn trả lời STAR — Account Executive / Client',
        titleEn: 'STAR Answer Outline — Account Executive',
        starBulletsVi: [
          'S/T (Bối cảnh): Khách hàng đang gặp vấn đề gì (ngân sách, tiến độ, hay lo ngại về ROI)?',
          'A (Hành động): Bạn đã lắng nghe, đề xuất phương án và chốt cam kết với các bên như thế nào?',
          'R (Kết quả): Ký được hợp đồng, giữ chân khách hàng (retention) hay tăng doanh thu bao nhiêu %?',
        ],
        starBulletsEn: [
          'S/T: Describe the client pain point, objection, or revenue target.',
          'A: Detail how you ran discovery, aligned expectations, and proposed value.',
          'R: Share deal size, retention rate, or upsell outcome.',
        ],
        keywords: [
          { en: 'align expectations', vi: 'thống nhất kỳ vọng' },
          { en: 'handle objections', vi: 'xử lý từ chối/lo ngại' },
          { en: 'win-win proposal', vi: 'đề xuất đôi bên cùng lợi' },
          { en: 'client retention', vi: 'giữ chân khách hàng' },
          { en: 'exceed quarterly quota', vi: 'vượt chỉ tiêu quý' },
        ],
        starterEn: 'When a key client pushed back on pricing, I first asked clarifying questions to uncover their core priority...',
      };
    }
    if (/research|strategy|analyst|data|business/i.test(pos)) {
      return {
        titleVi: 'Sườn trả lời STAR — Market Research / Strategy',
        titleEn: 'STAR Answer Outline — Market Research & Strategy',
        starBulletsVi: [
          'S/T (Bối cảnh): Câu hỏi kinh doanh cần giải quyết là gì (ra sản phẩm mới, định giá, hay đối thủ)?',
          'A (Hành động): Bạn thu thập dữ liệu gì (khảo sát, phỏng vấn, benchmark) và phân tích theo khung nào?',
          'R (Kết quả): Insight nào giúp lãnh đạo ra quyết định và tác động thực tế ra sao?',
        ],
        starBulletsEn: [
          'S/T: Frame the core business question or market gap.',
          'A: Mention your research methodology (surveys, competitor benchmark, segmentation).',
          'R: Highlight the key insight and the business decision it drove.',
        ],
        keywords: [
          { en: 'actionable insights', vi: 'phát hiện có thể hành động' },
          { en: 'competitor benchmarking', vi: 'so sánh đối thủ' },
          { en: 'customer segmentation', vi: 'phân khúc khách hàng' },
          { en: 'key takeaway', vi: 'kết luận trọng tâm' },
          { en: 'data-driven decision', vi: 'quyết định dựa trên dữ liệu' },
        ],
        starterEn: 'To answer that strategic question, I combined competitor benchmarking with customer interviews to uncover...',
      };
    }

    return {
      titleVi: 'Sườn trả lời nhanh theo cấu trúc STAR',
      titleEn: 'Quick STAR Interview Outline',
      starBulletsVi: [
        'Situation & Task: Nêu ngắn gọn bối cảnh dự án và trách nhiệm chính của bạn (1–2 câu).',
        'Action: Dùng "I" thay vì chỉ "We" — nêu rõ 2 bước cụ thể bạn trực tiếp làm.',
        'Result: Chốt lại kết quả đo được hoặc bài học áp dụng cho vị trí đang ứng tuyển.',
      ],
      starBulletsEn: [
        'Situation & Task: Set brief context and your exact responsibility (1-2 sentences).',
        'Action: Focus on "I" — explain 2 concrete steps you took.',
        'Result: Share a measurable outcome or key takeaway.',
      ],
      keywords: [
        { en: 'take ownership of', vi: 'chịu trách nhiệm chính về' },
        { en: 'tight deadline', vi: 'hạn chót gấp' },
        { en: 'cross-functional team', vi: 'nhóm liên phòng ban' },
        { en: 'measurable impact', vi: 'tác động đo lường được' },
        { en: 'prioritize tasks', vi: 'sắp xếp thứ tự ưu tiên' },
      ],
      starterEn: 'Sure — a good example of that was when my team faced a tight deadline, and I took ownership of...',
    };
  }

  if (role === 'workplace_comm') {
    if (topicId === 'wp_standup_progress') {
      return {
        titleVi: 'Gợi ý nhanh — Báo cáo tiến độ / Daily Stand-up',
        titleEn: 'Quick Hint — Progress Update / Stand-up',
        starBulletsVi: [
          'Hôm qua đã xong gì: "Yesterday, I wrapped up..."',
          'Hôm nay làm gì: "Today, my main focus is..."',
          'Có vướng mắc gì không: "One blocker I need support with is..."',
        ],
        starBulletsEn: [
          'Done: "Yesterday, I completed..."',
          'Next: "Today, my main priority is..."',
          'Blocker: "One thing blocking me right now is..."',
        ],
        keywords: [
          { en: 'on track', vi: 'đúng tiến độ' },
          { en: 'slight delay', vi: 'chậm nhẹ một chút' },
          { en: 'bottleneck / blocker', vi: 'điểm nghẽn / vướng mắc' },
          { en: 'by end of day (EOD)', vi: 'trước cuối ngày hôm nay' },
          { en: 'keep everyone posted', vi: 'cập nhật cho mọi người' },
        ],
        starterEn: 'Quick update from my side: we are on track with the main deliverable, and today I will focus on...',
      };
    }
    if (topicId === 'wp_polite_disagree') {
      return {
        titleVi: 'Gợi ý nhanh — Bất đồng lịch sự & Đề xuất thay thế',
        titleEn: 'Quick Hint — Polite Disagreement',
        starBulletsVi: [
          'Ghi nhận ý kiến đối phương trước ("I see where you are coming from...")',
          'Nêu rủi ro/góc nhìn khác nhẹ nhàng ("My only concern is...")',
          'Đề xuất giải pháp trung hòa ("What if we try... as a first step?")',
        ],
        starBulletsEn: [
          'Acknowledge their view first.',
          'Share your concern constructively with evidence.',
          'Propose a practical alternative.',
        ],
        keywords: [
          { en: 'valid point', vi: 'ý kiến hợp lý' },
          { en: 'trade-off', vi: 'sự đánh đổi' },
          { en: 'feasible timeline', vi: 'tiến độ khả thi' },
          { en: 'push back politely', vi: 'từ chối/phản hồi khéo' },
          { en: 'alternative approach', vi: 'hướng tiếp cận thay thế' },
        ],
        starterEn: 'I completely see your point, and I agree with the goal. My only concern is the timeline — what if we...',
      };
    }
    return {
      titleVi: 'Gợi ý nhanh — Giao tiếp công việc rõ ràng',
      titleEn: 'Quick Hint — Clear Workplace Communication',
      starBulletsVi: [
        'Mở đầu đi thẳng vào ý chính (1 câu tóm tắt mục đích).',
        'Nêu 1–2 ý hỗ trợ ngắn gọn (dùng First..., Second...).',
        'Kết thúc bằng câu hỏi xác nhận hoặc hành động tiếp theo (Next step).',
      ],
      starBulletsEn: [
        'Lead with the main point in 1 sentence.',
        'Add 1–2 concise supporting details.',
        'End with a clear next step or check-in question.',
      ],
      keywords: [
        { en: 'to clarify', vi: 'để làm rõ thêm' },
        { en: 'just to make sure', vi: 'để chắc chắn rằng' },
        { en: 'next steps', vi: 'các bước tiếp theo' },
        { en: 'follow up on', vi: 'theo dõi tiếp việc' },
        { en: 'on the same page', vi: 'hiểu thống nhất cùng nhau' },
      ],
      starterEn: 'Just to make sure we are on the same page, let me quickly summarize the key point...',
    };
  }

  return {
    titleVi: 'Gợi ý mở rộng câu trả lời (PREP)',
    titleEn: 'Quick Speaking Outline (PREP)',
    starBulletsVi: [
      'Point: Nêu trực tiếp quan điểm chính của bạn.',
      'Reason: Giải thích lý do ngắn gọn (Because / The main reason is...).',
      'Example: Đưa 1 ví dụ thực tế từ công việc hoặc cuộc sống.',
    ],
    starBulletsEn: [
      'Point: State your main idea clearly.',
      'Reason: Give one clear reason.',
      'Example: Add a brief personal or real-world example.',
    ],
    keywords: [
      { en: 'from my perspective', vi: 'theo góc nhìn của tôi' },
      { en: 'for instance', vi: 'ví dụ như' },
      { en: 'on the other hand', vi: 'mặt khác' },
      { en: 'to put it simply', vi: 'nói một cách đơn giản' },
      { en: 'as a result', vi: 'kết quả là' },
    ],
    starterEn: 'From my perspective, the main reason is that... For instance, ...',
  };
}
