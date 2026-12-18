import { CoachRole, PracticeTopic, TopicCategory } from '../types';

export const PRACTICE_TOPICS: PracticeTopic[] = [
  {
    id: 'free',
    category: 'free',
    title: 'Free Choice (Coach Decides)',
    titleVi: 'Tự do (Gia sư tự chọn chủ đề)',
    titleFa: 'Tự do (Gia sư tự chọn chủ đề)',
    prompt: '',
  },
  // Workplace Communication (5 practical 5-10 min scenarios)
  {
    id: 'wp_intro_smalltalk',
    category: 'workplace',
    title: 'Workplace: Self-Intro & Pre-Meeting Small Talk (5–10 min)',
    titleVi: 'Giới thiệu bản thân & Small talk đầu cuộc họp (5–10 phút)',
    titleFa: 'Giới thiệu bản thân & Small talk đầu cuộc họp (5–10 phút)',
    prompt:
      'Run a 5-10 minute realistic workplace scenario: the learner is joining an international team video call for the first time. Start with warm pre-meeting small talk (weather, weekend, work setup), then invite them to give a concise 1-minute self-introduction about their role and current focus. Give natural follow-up questions.',
  },
  {
    id: 'wp_standup_progress',
    category: 'workplace',
    title: 'Workplace: Progress Update / Daily Stand-up & Basic Metrics',
    titleVi: 'Báo cáo tiến độ / Daily Stand-up & Trình bày số liệu cơ bản',
    titleFa: 'Báo cáo tiến độ / Daily Stand-up & Trình bày số liệu cơ bản',
    prompt:
      'Act as an Engineering/Project Manager leading a 5-10 minute Daily Stand-up or weekly sync. Ask the learner to report what they completed, their key numbers/KPIs, what they are working on next, and any blockers or delays. Ask 1-2 clarifying questions about deadlines and priorities.',
  },
  {
    id: 'wp_mini_pitch',
    category: 'workplace',
    title: 'Workplace: 1–2 Minute Mini Pitch (Present a Short Idea)',
    titleVi: 'Trình bày ý tưởng ngắn (Mini pitch 1–2 phút)',
    titleFa: 'Trình bày ý tưởng ngắn (Mini pitch 1–2 phút)',
    prompt:
      'Act as a busy department lead giving the learner 1-2 minutes to pitch a new idea, workflow improvement, or campaign proposal. Listen to their pitch, then ask practical questions about cost, timeline, and expected business impact.',
  },
  {
    id: 'wp_clarify_slowdown',
    category: 'workplace',
    title: 'Workplace: Asking for Clarification & Asking to Slow Down',
    titleVi: 'Xin làm rõ hoặc nhờ nói chậm lại khi nghe chưa kịp',
    titleFa: 'Xin làm rõ hoặc nhờ nói chậm lại khi nghe chưa kịp',
    prompt:
      'Act as a fast-speaking international colleague explaining a project handoff with several details and acronyms. Encourage the learner to politely interrupt, ask you to slow down or repeat, paraphrase to confirm understanding, and verify next steps.',
  },
  {
    id: 'wp_polite_disagree',
    category: 'workplace',
    title: 'Workplace: Polite Disagreement & Handling Tough Requests',
    titleVi: 'Trao đổi bất đồng lịch sự / Xử lý yêu cầu khó từ sếp & khách hàng',
    titleFa: 'Trao đổi bất đồng lịch sự / Xử lý yêu cầu khó từ sếp & khách hàng',
    prompt:
      'Act as a demanding stakeholder or client asking for an urgent scope addition with an unrealistic deadline. Prompt the learner to acknowledge your request, politely push back with clear trade-offs, and negotiate a realistic alternative.',
  },
  // Job Interview
  {
    id: 'job_custom_jd',
    category: 'interview',
    title: 'Interview: Custom Role & JD (STAR + Follow-ups)',
    titleVi: 'Phỏng vấn theo Vị trí & JD tùy chỉnh ở trên',
    titleFa: 'Phỏng vấn theo Vị trí & JD tùy chỉnh ở trên',
    prompt:
      'Conduct a structured job interview strictly tailored to the custom role, JD, experience summary, and interview type provided in the session brief. Ask one question at a time and probe for concrete actions and results.',
  },
  {
    id: 'job_behavioral_star',
    category: 'interview',
    title: 'Interview: Leadership & Conflict Resolution (STAR)',
    titleVi: 'Phỏng vấn hành vi: Dẫn dắt & Xử lý mâu thuẫn (STAR)',
    titleFa: 'Phỏng vấn hành vi: Dẫn dắt & Xử lý mâu thuẫn (STAR)',
    prompt:
      'Conduct a behavioral job interview focusing on leadership, handling tight deadlines, and resolving team conflicts using the STAR method (Situation, Task, Action, Result).',
  },
  {
    id: 'job_software_system',
    category: 'interview',
    title: 'Interview: Technical / Domain Problem Solving',
    titleVi: 'Phỏng vấn chuyên môn & Giải quyết tình huống thực tế',
    titleFa: 'Phỏng vấn chuyên môn & Giải quyết tình huống thực tế',
    prompt:
      'Conduct a domain-focused professional interview covering past projects, troubleshooting difficult bottlenecks, and explaining trade-offs clearly in English.',
  },
  // IELTS Part 1
  {
    id: 'p1_hometown_accom',
    category: 'ielts_part1',
    title: 'Part 1: Hometown & Accommodation',
    titleVi: 'IELTS Part 1: Quê quán & Nơi ở',
    titleFa: 'IELTS Part 1: Quê quán & Nơi ở',
    prompt:
      'Conduct an IELTS Speaking Part 1 interview focusing on Hometown, Neighborhood, and Accommodation. Ask 4-5 short, direct personal questions one by one.',
  },
  {
    id: 'p1_work_studies',
    category: 'ielts_part1',
    title: 'Part 1: Work, Studies & Daily Routine',
    titleVi: 'IELTS Part 1: Công việc, Học tập & Thói quen',
    titleFa: 'IELTS Part 1: Công việc, Học tập & Thói quen',
    prompt:
      'Conduct an IELTS Speaking Part 1 interview focusing on Work, Academic Studies, and Daily Routine. Ask concise personal questions one at a time.',
  },
  {
    id: 'p1_tech_reading',
    category: 'ielts_part1',
    title: 'Part 1: Technology, Apps & Reading Habits',
    titleVi: 'IELTS Part 1: Công nghệ, Ứng dụng & Đọc sách',
    titleFa: 'IELTS Part 1: Công nghệ, Ứng dụng & Đọc sách',
    prompt:
      'Conduct an IELTS Speaking Part 1 interview focusing on Technology, Mobile Apps, and Reading Habits. Keep questions natural and conversational.',
  },
  // IELTS Part 2 Cue Cards
  {
    id: 'p2_memorable_journey',
    category: 'ielts_part2',
    title: 'Part 2 Cue Card: A Memorable Journey',
    titleVi: 'IELTS Part 2: Một chuyến đi đáng nhớ',
    titleFa: 'IELTS Part 2: Một chuyến đi đáng nhớ',
    prompt:
      'Conduct an IELTS Speaking Part 2 Long Turn on the cue card "Describe a memorable journey you have made". Invite the candidate to speak for 1-2 minutes uninterrupted, then ask 1-2 brief rounding-off questions.',
    cueBullets: [
      'Where you went and how you traveled',
      'Who you went with',
      'What you did and saw during the trip',
      'And explain why this journey was so memorable to you',
    ],
    prepSeconds: 60,
    speakSeconds: 120,
  },
  {
    id: 'p2_skill_learned',
    category: 'ielts_part2',
    title: 'Part 2 Cue Card: A Useful Skill You Learned',
    titleVi: 'IELTS Part 2: Một kỹ năng hữu ích bạn đã học',
    titleFa: 'IELTS Part 2: Một kỹ năng hữu ích bạn đã học',
    prompt:
      'Conduct an IELTS Speaking Part 2 Long Turn on the cue card "Describe a useful skill you learned outside of school". Let the candidate speak for up to 2 minutes, then ask follow-up questions.',
    cueBullets: [
      'What the skill is and when you learned it',
      'How you learned it and who helped you',
      'How often you use this skill today',
      'And explain why you think this skill is valuable',
    ],
    prepSeconds: 60,
    speakSeconds: 120,
  },
  {
    id: 'p2_inspiring_person',
    category: 'ielts_part2',
    title: 'Part 2 Cue Card: A Person Who Inspired You',
    titleVi: 'IELTS Part 2: Người truyền cảm hứng cho bạn',
    titleFa: 'IELTS Part 2: Người truyền cảm hứng cho bạn',
    prompt:
      'Conduct an IELTS Speaking Part 2 Long Turn on the cue card "Describe a person who has inspired you to achieve a goal". Listen attentively to their 1-2 minute monologue before asking follow-ups.',
    cueBullets: [
      'Who this person is and how you know them',
      'What qualities or achievements they have',
      'How they encouraged or inspired you',
      'And explain how they influenced your life',
    ],
    prepSeconds: 60,
    speakSeconds: 120,
  },
  {
    id: 'p2_book_movie',
    category: 'ielts_part2',
    title: 'Part 2 Cue Card: A Book or Film That Changed Your Perspective',
    titleVi: 'IELTS Part 2: Cuốn sách hoặc bộ phim thay đổi góc nhìn của bạn',
    titleFa: 'IELTS Part 2: Cuốn sách hoặc bộ phim thay đổi góc nhìn của bạn',
    prompt:
      'Conduct an IELTS Speaking Part 2 Long Turn on the cue card "Describe a book or film that made a strong impression on you". Let the user deliver a 1-2 minute talk, then ask follow-up questions.',
    cueBullets: [
      'What the book or film is about',
      'When and why you read or watched it',
      'Which character or idea stood out most',
      'And explain how it changed your perspective',
    ],
    prepSeconds: 60,
    speakSeconds: 120,
  },
  // IELTS Part 3
  {
    id: 'p3_ai_workplace',
    category: 'ielts_part3',
    title: 'Part 3: AI, Automation & Future of Work',
    titleVi: 'IELTS Part 3: AI, Tự động hóa & Tương lai việc làm',
    titleFa: 'IELTS Part 3: AI, Tự động hóa & Tương lai việc làm',
    prompt:
      'Conduct an IELTS Speaking Part 3 analytical discussion on Artificial Intelligence, Automation, and the Future of Work. Ask abstract, analytical questions and challenge the candidate to justify their views.',
  },
  {
    id: 'p3_environment_cities',
    category: 'ielts_part3',
    title: 'Part 3: Urbanization & Environmental Protection',
    titleVi: 'IELTS Part 3: Đô thị hóa & Bảo vệ môi trường',
    titleFa: 'IELTS Part 3: Đô thị hóa & Bảo vệ môi trường',
    prompt:
      'Conduct an IELTS Speaking Part 3 discussion on Urbanization, Public Transport, and Environmental Responsibility. Encourage advanced vocabulary and nuanced arguments.',
  },
  // Debate
  {
    id: 'debate_remote_work',
    category: 'debate',
    title: 'Debate: Remote Work vs. Office Culture',
    titleVi: 'Tranh biện: Làm việc từ xa vs Văn phòng',
    titleFa: 'Tranh biện: Làm việc từ xa vs Văn phòng',
    prompt:
      'Debate the motion: "Remote work is superior to traditional office culture for both productivity and well-being." Take the opposing stance to whichever side the user chooses.',
  },
  {
    id: 'debate_social_media',
    category: 'debate',
    title: 'Debate: Does Social Media Do More Harm Than Good?',
    titleVi: 'Tranh biện: Mạng xã hội lợi hay hại nhiều hơn?',
    titleFa: 'Tranh biện: Mạng xã hội lợi hay hại nhiều hơn?',
    prompt:
      'Debate the motion: "Social media platforms have done more harm than good to modern society." Challenge the user with counterarguments and ask for evidence.',
  },
  // Shadowing
  {
    id: 'shadow_beginner',
    category: 'shadowing',
    title: 'Shadowing: Daily Life (Beginner)',
    titleVi: 'Shadowing: Giao tiếp hàng ngày (Cơ bản)',
    titleFa: 'Shadowing: Giao tiếp hàng ngày (Cơ bản)',
    prompt:
      'Run a shadowing drill with short, simple sentences about daily routines, greetings, and common situations. Speak slowly and clearly. Wait for the user to repeat each sentence before proceeding.',
  },
  {
    id: 'shadow_intermediate',
    category: 'shadowing',
    title: 'Shadowing: News & Current Events (Intermediate)',
    titleVi: 'Shadowing: Tin tức & Công nghệ (Trung cấp)',
    titleFa: 'Shadowing: Tin tức & Công nghệ (Trung cấp)',
    prompt:
      'Run a shadowing drill with medium-length sentences about news headlines, technology trends, and world events. Use natural connected speech and moderate speed.',
  },
  {
    id: 'shadow_advanced',
    category: 'shadowing',
    title: 'Shadowing: Academic & TED Talks (Advanced)',
    titleVi: 'Shadowing: Học thuật & TED Talks (Nâng cao)',
    titleFa: 'Shadowing: Học thuật & TED Talks (Nâng cao)',
    prompt:
      'Run an advanced shadowing drill with complex, multi-clause sentences drawn from academic lectures, TED Talks, and scientific writing. Use natural pace with connected speech features like linking, elision, and assimilation.',
  },
  // Pronunciation Drill
  {
    id: 'pron_minimal_pairs',
    category: 'pronunciation',
    title: 'Pronunciation: Minimal Pairs Drill',
    titleVi: 'Phát âm: Luyện cặp âm dễ nhầm (Minimal Pairs)',
    titleFa: 'Phát âm: Luyện cặp âm dễ nhầm (Minimal Pairs)',
    prompt:
      'Drill minimal pairs (ship/sheep, bat/bet, thin/sin, light/right, etc.). Present each pair, model the sounds, and have the user practice distinguishing and producing them correctly.',
  },
  {
    id: 'pron_stress_intonation',
    category: 'pronunciation',
    title: 'Pronunciation: Stress & Intonation Patterns',
    titleVi: 'Phát âm: Trọng âm & Ngữ điệu câu',
    titleFa: 'Phát âm: Trọng âm & Ngữ điệu câu',
    prompt:
      'Focus on English word stress (PHOtograph vs photoGRAPHic), sentence stress, and intonation patterns. Practice rising/falling tones for questions and statements. Include compound nouns and phrasal verbs.',
  },
  {
    id: 'pron_connected_speech',
    category: 'pronunciation',
    title: 'Pronunciation: Connected Speech & Linking',
    titleVi: 'Phát âm: Nối âm & Luyến âm tự nhiên',
    titleFa: 'Phát âm: Nối âm & Luyến âm tự nhiên',
    prompt:
      'Practice connected speech features: linking ("an apple" → "anapple"), elision ("next day" → "nex day"), assimilation ("ten people" → "tem people"), and weak forms. Use natural sentence contexts.',
  },
  // Storytelling
  {
    id: 'story_retelling',
    category: 'storytelling',
    title: 'Story Retelling Practice',
    titleVi: 'Luyện kể lại câu chuyện ngắn',
    titleFa: 'Luyện kể lại câu chuyện ngắn',
    prompt:
      'Tell the user a short, interesting story (3-4 sentences). Then ask them to retell it in their own words. Evaluate their use of narrative tenses, cohesion, and vocabulary. Give feedback and tell another story.',
  },
  {
    id: 'story_building',
    category: 'storytelling',
    title: 'Collaborative Story Building',
    titleVi: 'Cùng AI sáng tạo câu chuyện',
    titleFa: 'Cùng AI sáng tạo câu chuyện',
    prompt:
      'Build a story together with the user. Start with an opening sentence and take turns adding to the plot. Encourage the user to use complex sentences, descriptive language, and narrative devices. Correct grammar gently.',
  },
  // Vocabulary Drill
  {
    id: 'vocab_academic',
    category: 'vocab_drill',
    title: 'Academic Word List Drill',
    titleVi: 'Luyện từ vựng học thuật (AWL)',
    titleFa: 'Luyện từ vựng học thuật (AWL)',
    prompt:
      'Teach and drill words from the Academic Word List. For each word: define it, give example sentences, ask the user to create their own sentences, and test with fill-in-the-blank exercises.',
  },
  {
    id: 'vocab_idioms',
    category: 'vocab_drill',
    title: 'Idioms & Phrasal Verbs Practice',
    titleVi: 'Luyện thành ngữ & Cụm động từ (Phrasal Verbs)',
    titleFa: 'Luyện thành ngữ & Cụm động từ (Phrasal Verbs)',
    prompt:
      'Teach common English idioms and phrasal verbs. For each one: explain the meaning, give 2 example sentences, ask the user to use it in context. Mix formal and informal registers.',
  },
  {
    id: 'vocab_collocations',
    category: 'vocab_drill',
    title: 'Collocations & Word Partnerships',
    titleVi: 'Luyện cụm từ kết hợp tự nhiên (Collocations)',
    titleFa: 'Luyện cụm từ kết hợp tự nhiên (Collocations)',
    prompt:
      'Drill natural English collocations. Present correct vs incorrect partnerships ("make a decision" not "do a decision", "heavy rain" not "strong rain"). Quiz the user and provide memorable examples.',
  },
  // Real-Life Roleplay Scenarios
  {
    id: 'rp_airport_customs',
    category: 'roleplay',
    title: 'Roleplay: Airport Immigration & Lost Luggage',
    titleVi: 'Nhập vai: Hải quan sân bay & Thất lạc hành lý',
    titleFa: 'Nhập vai: Hải quan sân bay & Thất lạc hành lý',
    prompt:
      'Act as an airport immigration officer and then baggage service agent. Ask the traveler about their visa purpose, return ticket, and help them file a lost luggage report with realistic follow-up questions.',
  },
  {
    id: 'rp_doctor_visit',
    category: 'roleplay',
    title: 'Roleplay: Doctor Appointment & Symptoms',
    titleVi: 'Nhập vai: Khám bác sĩ & Mô tả triệu chứng',
    titleFa: 'Nhập vai: Khám bác sĩ & Mô tả triệu chứng',
    prompt:
      'Act as a sympathetic general practitioner (doctor) at a clinic. Ask the patient about their symptoms, duration, medical history, and allergies, then explain a treatment plan.',
  },
  {
    id: 'rp_hotel_restaurant',
    category: 'roleplay',
    title: 'Roleplay: Hotel Room Issue & Restaurant Order',
    titleVi: 'Nhập vai: Xử lý sự cố khách sạn & Gọi món nhà hàng',
    titleFa: 'Nhập vai: Xử lý sự cố khách sạn & Gọi món nhà hàng',
    prompt:
      'Act as a hotel front-desk manager handling a noisy room complaint, followed by a fine-dining waiter helping with dietary restrictions and menu recommendations.',
  },
  {
    id: 'rp_salary_negotiation',
    category: 'roleplay',
    title: 'Roleplay: Salary Negotiation & Promotion',
    titleVi: 'Nhập vai: Đàm phán lương & Thăng tiến với quản lý',
    titleFa: 'Nhập vai: Đàm phán lương & Thăng tiến với quản lý',
    prompt:
      'Act as a company department director in an annual review. Listen to the employee pitch their achievements and negotiate salary/benefits firmly but fairly.',
  },
];

export function getSuggestedCategoriesForRole(role: CoachRole): TopicCategory[] {
  switch (role) {
    case 'ielts_examiner':
      return ['free', 'ielts_part1', 'ielts_part2', 'ielts_part3', 'custom'];
    case 'job_interview':
      return ['interview', 'free', 'custom'];
    case 'workplace_comm':
      return ['workplace', 'free', 'custom'];
    case 'debate_partner':
      return ['free', 'debate', 'custom'];
    case 'shadowing_coach':
      return ['free', 'shadowing', 'custom'];
    case 'pronunciation_drill':
      return ['free', 'pronunciation', 'custom'];
    case 'roleplay_scenario':
      return ['free', 'roleplay', 'custom'];
    case 'storytelling':
      return ['free', 'storytelling', 'custom'];
    case 'vocabulary_builder':
      return ['free', 'vocab_drill', 'custom'];
    case 'friendly_chat':
    default:
      return [
        'free',
        'workplace',
        'interview',
        'ielts_part1',
        'ielts_part2',
        'ielts_part3',
        'debate',
        'shadowing',
        'pronunciation',
        'roleplay',
        'storytelling',
        'vocab_drill',
        'custom',
      ];
  }
}

export function buildCustomTopic(customPrompt: string): PracticeTopic {
  const trimmed = customPrompt.trim();
  return {
    id: 'custom',
    category: 'custom',
    title: trimmed ? `Custom: ${trimmed.slice(0, 48)}` : 'Custom Topic',
    titleVi: trimmed ? `Chủ đề riêng: ${trimmed.slice(0, 48)}` : 'Chủ đề tùy chỉnh',
    titleFa: trimmed ? `Chủ đề riêng: ${trimmed.slice(0, 48)}` : 'Chủ đề tùy chỉnh',
    prompt: trimmed
      ? `Focus the speaking session on this custom topic requested by the learner: "${trimmed}". Ask relevant, engaging questions and guide the conversation around it.`
      : '',
  };
}
