import React from 'react';
import { CoachRole } from '../types';
import { speakText } from '../utils/exporters';
import { useLang, useT } from '../i18n/store';
import { Lightbulb, Volume2, X } from 'lucide-react';

interface PhraseItem {
  phrase: string;
  meaningVi: string;
  tag: string;
}

const ROLE_PHRASES: Record<CoachRole, PhraseItem[]> = {
  workplace_comm: [
    {
      phrase: 'Quick update from my side: we are on track with the main deliverable.',
      meaningVi: 'Cập nhật nhanh từ phía mình: phần việc chính đang đúng tiến độ.',
      tag: 'Daily Stand-up',
    },
    {
      phrase: 'Sorry to jump in — could you say that again a bit more slowly?',
      meaningVi: 'Xin lỗi cho mình ngắt lời chút — bạn nói lại chậm hơn một chút được không?',
      tag: 'Nhờ nói chậm',
    },
    {
      phrase: 'Just to make sure we are on the same page, does that mean...?',
      meaningVi: 'Để chắc chắn cả hai hiểu thống nhất, ý bạn là... phải không?',
      tag: 'Xác nhận ý',
    },
    {
      phrase: 'I see your point. My only concern is the timeline — what if we prioritize phase one first?',
      meaningVi: 'Mình hiểu ý bạn. Điều duy nhất mình lo là tiến độ — hay mình ưu tiên giai đoạn 1 trước nhé?',
      tag: 'Bất đồng lịch sự',
    },
    {
      phrase: 'In short, this approach could save us about 20% of manual effort each week.',
      meaningVi: 'Tóm lại, cách này có thể giúp đội tiết kiệm khoảng 20% công sức thủ công mỗi tuần.',
      tag: 'Mini Pitch',
    },
    {
      phrase: 'How has your week been so far? Ready to dive into today’s agenda?',
      meaningVi: 'Tuần này của bạn thế nào? Mình bắt đầu vào nội dung cuộc họp hôm nay nhé?',
      tag: 'Small Talk',
    },
  ],
  job_interview: [
    {
      phrase: 'In my previous role, I took full ownership of optimizing our workflow.',
      meaningVi: 'Ở vị trí trước, tôi chịu trách nhiệm chính việc tối ưu quy trình làm việc.',
      tag: 'STAR Action',
    },
    {
      phrase: 'The main bottleneck we faced was a tight deadline with limited resources.',
      meaningVi: 'Điểm nghẽn lớn nhất chúng tôi gặp phải là hạn chót gấp và nguồn lực hạn chế.',
      tag: 'STAR Situation',
    },
    {
      phrase: 'As a measurable result, we boosted conversion rates by 25 percent.',
      meaningVi: 'Kết quả đo lường được là chúng tôi đã tăng tỷ lệ chuyển đổi thêm 25%.',
      tag: 'STAR Result',
    },
    {
      phrase: 'When priorities conflict, I align with stakeholders based on business impact.',
      meaningVi: 'Khi các ưu tiên xung đột, tôi thống nhất với các bên dựa trên tác động kinh doanh.',
      tag: 'Leadership',
    },
    {
      phrase: 'That is a great question — let me share a concrete example from last year.',
      meaningVi: 'Câu hỏi rất hay — để tôi chia sẻ một ví dụ thực tế từ năm ngoái.',
      tag: 'Câu giờ tự nhiên',
    },
    {
      phrase: 'What excites me most about this role is the chance to apply my skills to...',
      meaningVi: 'Điều khiến tôi hào hứng nhất ở vị trí này là cơ hội áp dụng kỹ năng vào...',
      tag: 'Motivation',
    },
  ],
  ielts_examiner: [
    {
      phrase: 'From my perspective, a compelling argument can be made that...',
      meaningVi: 'Theo góc nhìn của tôi, có một lập luận rất thuyết phục rằng...',
      tag: 'Band 8+ Opener',
    },
    {
      phrase: 'Having said that, we should not overlook the downside of...',
      meaningVi: 'Tuy nhiên, chúng ta cũng không nên bỏ qua mặt hạn chế của...',
      tag: 'Contrast',
    },
    {
      phrase: 'What stands out most to me is the sheer scale of...',
      meaningVi: 'Điều nổi bật nhất với tôi là quy mô rộng lớn của...',
      tag: 'Emphasis',
    },
    {
      phrase: 'It goes without saying that this plays a pivotal role in...',
      meaningVi: 'Hiển nhiên điều này đóng vai trò then chốt trong...',
      tag: 'Lexical',
    },
  ],
  shadowing_coach: [
    {
      phrase: 'I was gonna call you, but I kinda lost track of time.',
      meaningVi: 'Nối âm tự nhiên: gonna / kinda / lost_track_of',
      tag: 'Connected Speech',
    },
    {
      phrase: 'Could you tell her that I will be there in a bit?',
      meaningVi: 'Nuốt âm /h/ ở tell_her và nối âm in_a_bit',
      tag: 'Linking',
    },
    {
      phrase: 'What did you end up doing over the weekend?',
      meaningVi: 'Luyến âm What_did_you trong giao tiếp nhanh',
      tag: 'Assimilation',
    },
    {
      phrase: 'It is not what you say, it is the way that you say it.',
      meaningVi: 'Nhấn trọng âm câu vào từ khóa: NOT WHAT / WAY',
      tag: 'Sentence Stress',
    },
  ],
  pronunciation_drill: [
    {
      phrase: 'Three thin thieves thought a thousand thoughts.',
      meaningVi: 'Luyện âm /θ/ vô thanh (đặt nhẹ đầu lưỡi giữa hai răng)',
      tag: 'Unvoiced TH',
    },
    {
      phrase: 'She sells seashells by the seashore.',
      meaningVi: 'Phân biệt âm /s/ và /ʃ/ (sh)',
      tag: 'S vs SH',
    },
    {
      phrase: 'The sheep on the ship slipped on a sheet.',
      meaningVi: 'Phân biệt nguyên âm dài /iː/ (sheep) và ngắn /ɪ/ (ship)',
      tag: 'Minimal Pair',
    },
    {
      phrase: 'Photograph, Photographer, Photographic',
      meaningVi: 'Dịch chuyển trọng âm theo họ từ',
      tag: 'Word Stress',
    },
  ],
  roleplay_scenario: [
    {
      phrase: 'I was wondering if it would be possible to upgrade my room?',
      meaningVi: 'Không biết liệu có thể nâng hạng phòng cho tôi được không?',
      tag: 'Polite Request',
    },
    {
      phrase: 'I am afraid there seems to be a slight mix-up with my reservation.',
      meaningVi: 'Tôi e rằng có chút nhầm lẫn với thông tin đặt chỗ của tôi.',
      tag: 'Problem Solving',
    },
    {
      phrase: 'Given my track record over the past year, I would like to discuss...',
      meaningVi: 'Dựa trên kết quả làm việc năm qua, tôi muốn trao đổi về...',
      tag: 'Negotiation',
    },
    {
      phrase: 'Could you walk me through the next steps in this process?',
      meaningVi: 'Bạn có thể hướng dẫn giúp tôi các bước tiếp theo trong quy trình này không?',
      tag: 'Clarification',
    },
  ],
  storytelling: [
    {
      phrase: 'Little did I know that this decision would change everything.',
      meaningVi: 'Tôi hoàn toàn không ngờ quyết định đó lại thay đổi mọi thứ.',
      tag: 'Inversion Hook',
    },
    {
      phrase: 'Out of the blue, I bumped into an old friend from college.',
      meaningVi: 'Bất ngờ thay, tôi tình cờ gặp lại một người bạn đại học cũ.',
      tag: 'Narrative Turn',
    },
    {
      phrase: 'To make a long story short, everything worked out in the end.',
      meaningVi: 'Nói ngắn gọn thì cuối cùng mọi chuyện đều ổn thỏa.',
      tag: 'Wrap-up',
    },
    {
      phrase: 'Looking back on it now, it was definitely a blessing in disguise.',
      meaningVi: 'Nhìn lại bây giờ, đó thực sự là "trong cái rủi có cái may".',
      tag: 'Reflection',
    },
  ],
  vocabulary_builder: [
    {
      phrase: 'Artificial intelligence is a double-edged sword in modern education.',
      meaningVi: 'Con dao hai lưỡi (vừa có lợi vừa có hại)',
      tag: 'C1 Idiom',
    },
    {
      phrase: 'Urgent policies are needed to mitigate the adverse effects of pollution.',
      meaningVi: 'Giảm thiểu các tác động bất lợi của ô nhiễm',
      tag: 'Collocation',
    },
    {
      phrase: 'Smartphones have become ubiquitous in everyday life.',
      meaningVi: 'Phổ biến khắp mọi nơi trong đời sống hàng ngày',
      tag: 'Academic C1',
    },
    {
      phrase: 'You really hit the nail on the head with that observation.',
      meaningVi: 'Bạn nói trúng phóc trọng tâm vấn đề rồi đấy!',
      tag: 'Native Idiom',
    },
  ],
  debate_partner: [
    {
      phrase: 'While I see the merit in your point, the empirical evidence suggests...',
      meaningVi: 'Dù tôi thấy điểm hợp lý trong ý của bạn, nhưng bằng chứng thực tế lại cho thấy...',
      tag: 'Rebuttal',
    },
    {
      phrase: 'That argument overlooks a crucial factor, namely...',
      meaningVi: 'Lập luận đó đang bỏ qua một yếu tố then chốt, đó là...',
      tag: 'Counter',
    },
    {
      phrase: 'On the flip side, regulating this too strictly could stifle innovation.',
      meaningVi: 'Ở chiều ngược lại, siết quy định quá chặt có thể kìm hãm đổi mới.',
      tag: 'Balance',
    },
    {
      phrase: 'Correlation does not necessarily imply causation in this case.',
      meaningVi: 'Tương quan không nhất thiết đồng nghĩa với quan hệ nhân quả.',
      tag: 'Logic',
    },
  ],
  friendly_chat: [
    {
      phrase: 'To be honest, I have been super into photography lately.',
      meaningVi: 'Thật lòng mà nói, dạo này mình rất mê chụp ảnh.',
      tag: 'Natural',
    },
    {
      phrase: 'That reminds me of something hilarious that happened last week.',
      meaningVi: 'Chuyện đó làm mình nhớ tới một tình huống cực kỳ buồn cười tuần trước.',
      tag: 'Conversational',
    },
    {
      phrase: 'I am torn between staying in and going out tonight.',
      meaningVi: 'Mình đang phân vân giữa việc ở nhà hay ra ngoài tối nay.',
      tag: 'Idiom',
    },
    {
      phrase: 'We are totally on the same wavelength about that!',
      meaningVi: 'Tụi mình hoàn toàn cùng tần số về chuyện đó luôn!',
      tag: 'Connection',
    },
  ],
};

interface Props {
  role: CoachRole;
  onClose?: () => void;
}

export const PhraseBooster: React.FC<Props> = ({ role, onClose }) => {
  const t = useT();
  const [lang] = useLang();
  const list = ROLE_PHRASES[role] || ROLE_PHRASES.workplace_comm;

  return (
    <div className="w-full max-w-3xl bg-slate-900/95 border border-amber-500/35 rounded-2xl p-3.5 sm:p-4 shadow-xl">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-300 shrink-0">
            <Lightbulb className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-white truncate">{t('booster.title')}</h3>
            <p className="text-xs text-slate-400">{t('booster.subtitle')}</p>
          </div>
        </div>
        {onClose && (
          <button
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[45dvh] overflow-y-auto pr-1">
        {list.map((item, idx) => (
          <button
            key={idx}
            onClick={() => speakText(item.phrase, 0.92)}
            className="text-start bg-slate-950/85 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/40 rounded-xl p-3 transition group flex flex-col justify-between gap-1.5 min-h-[48px]"
          >
            <div className="flex items-start justify-between gap-2 w-full" dir="ltr">
              <span className="text-xs sm:text-sm font-medium text-slate-100 group-hover:text-amber-200 leading-snug">
                &ldquo;{item.phrase}&rdquo;
              </span>
              <Volume2 className="w-4 h-4 text-slate-500 group-hover:text-amber-400 shrink-0 mt-0.5" />
            </div>
            <div className="flex items-center justify-between gap-2 w-full mt-0.5 flex-wrap">
              <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[10px] font-semibold">
                {item.tag}
              </span>
              {lang === 'vi' && (
                <span className="text-xs text-slate-400 leading-snug">{item.meaningVi}</span>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
