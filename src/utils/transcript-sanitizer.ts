/**
 * Mandatory sanitizer and streaming chunk merger for AI spoken transcripts.
 * Eliminates Gemini Live control tokens (<ctrl46>, <|...|>), leaked chain-of-thought
 * markdown headers/paragraphs, and missing spaces around punctuation.
 */

const CONTROL_TOKEN_RE = /<ctrl\d+>/gi;
const PIPE_TOKEN_RE = /<\|[^|]+\|>/g;
// Strip non-printable ASCII control chars (keep \n and \t temporarily) and zero-width chars
const INVISIBLE_CHAR_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g;

const META_REASONING_KEYWORDS_RE =
  /\b(analyz(?:ing|e)|reflect(?:ing|ion)|thinking|planning|setting the stage|consider(?:ing|ation)|formulat(?:ing|e)|evaluat(?:ing|e)|draft(?:ing|ed)|respond(?:ing|se)|the user(?:'s)?|user(?:'s)?\s+(?:input|message|question|response|goal|level|answer)|my\s+(?:response|reply|goal|approach|strategy|persona|tone|next)|acknowledg(?:ing|e)|encourag(?:ing|e)|guid(?:ing|e)|assess(?:ing|ment)|clarify(?:ing)?|pivot(?:ing)?|transition(?:ing)?|building rapport|internal\s+thought|reasoning|thought\s+process|opening\s+(?:question|greeting)|keep(?:ing)?\s+it\s+(?:brief|concise|natural)|coach(?:ing)?\s+(?:strategy|persona))\b/i;

const MARKDOWN_THOUGHT_BLOCK_RE = /\*\*[^*]{3,80}\*\*[\s\S]*?(?=\n\n|$)/g;

const STANDALONE_THOUGHT_LINE_RE =
  /^(?:thought|thinking process|internal monologue|reasoning|analysis)\s*:\s*.*$/gim;

const INLINE_META_SENTENCE_RE =
  /(?:^|\n)\s*(?:I am reflecting on|I'm reflecting on|I'm setting the stage|I am setting the stage|Let me analyze|My goal here is to|I should acknowledge the user|I need to respond to the user|I will greet the user|I'll start by acknowledging)[^\n]*(?:\n|$)/gi;

/**
 * Normalizes punctuation spacing without breaking decimals (3.5), times (10:30),
 * or thousands separators (1,000).
 */
export function normalizePunctuationSpacing(text: string): string {
  if (!text) return '';
  return text
    // Space after sentence-ending punctuation or semicolon before a letter/quote/paren
    .replace(/([.?!;])([A-Za-zÀ-ỹ"'(])/g, '$1 $2')
    // Space after comma or colon before a letter (preserves 1,000 and 10:30)
    .replace(/([,:])([A-Za-zÀ-ỹ])/g, '$1 $2')
    // Space after closing parenthesis before a letter/digit
    .replace(/(\))([A-Za-z0-9À-ỹ])/g, '$1 $2')
    // Remove space before standard punctuation
    .replace(/\s+([.?!,;:])/g, '$1')
    // Collapse repeated spaces
    .replace(/[ \t]{2,}/g, ' ');
}

/**
 * Strips control tokens, leaked chain-of-thought blocks, and cleans spacing.
 * Safe to run on both streaming chunks and final utterances.
 */
export function sanitizeAiText(raw: string): string {
  if (!raw) return '';

  let cleaned = raw
    .replace(CONTROL_TOKEN_RE, '')
    .replace(PIPE_TOKEN_RE, '')
    .replace(INVISIBLE_CHAR_RE, '');

  // Remove markdown-headed thought blocks (e.g., "**Analyzing the User's Input**\nI am reflecting on...")
  cleaned = cleaned.replace(MARKDOWN_THOUGHT_BLOCK_RE, (block) => {
    const headerMatch = /^\*\*([^*]{3,80})\*\*/.exec(block);
    const header = headerMatch ? headerMatch[1] : '';
    if (META_REASONING_KEYWORDS_RE.test(header) || META_REASONING_KEYWORDS_RE.test(block)) {
      return '';
    }
    return block;
  });

  // Remove standalone thought prefixes & meta-reasoning lines
  cleaned = cleaned
    .replace(STANDALONE_THOUGHT_LINE_RE, '')
    .replace(INLINE_META_SENTENCE_RE, '\n');

  // If the entire remaining text is a pure meta-reasoning sentence, drop it
  const trimmedCheck = cleaned.trim();
  if (
    trimmedCheck &&
    /^(?:I(?:'m| am)\s+(?:analyzing|reflecting|planning|setting the stage|considering|formulating|evaluating|drafting)|Let me\s+(?:analyze|think|plan|consider))/i.test(
      trimmedCheck,
    ) &&
    META_REASONING_KEYWORDS_RE.test(trimmedCheck)
  ) {
    return '';
  }

  // Normalize line breaks to clean single spaces for live spoken captions
  cleaned = cleaned
    .replace(/\r\n/g, '\n')
    .replace(/\n{2,}/g, ' ')
    .replace(/\n/g, ' ');

  cleaned = normalizePunctuationSpacing(cleaned);

  return cleaned.trim();
}

/**
 * Strips only control tokens / thought blocks from a streaming chunk while preserving
 * meaningful leading/trailing spaces needed for boundary merging.
 */
function sanitizeChunkPreserveEdges(chunk: string): string {
  if (!chunk) return '';
  const hasLeadingSpace = /^\s/.test(chunk);
  const hasTrailingSpace = /\s$/.test(chunk);
  const core = sanitizeAiText(chunk);
  if (!core) return '';
  return `${hasLeadingSpace ? ' ' : ''}${core}${hasTrailingSpace ? ' ' : ''}`;
}

/**
 * Safely merges a new streaming chunk onto previous AI transcript text:
 * - Filters out control tokens and thought leaks in the chunk.
 * - Inserts a missing space at the boundary (especially after ., ?, !, ,, ;, :).
 * - Preserves normal subword streaming ("Hel" + "lo" -> "Hello").
 */
export function mergeStreamingChunk(prev: string, chunk: string): string {
  const cleanPrev = prev ? prev.replace(CONTROL_TOKEN_RE, '').replace(PIPE_TOKEN_RE, '') : '';
  const cleanChunk = sanitizeChunkPreserveEdges(chunk);

  if (!cleanChunk.trim()) {
    return cleanPrev;
  }
  if (!cleanPrev.trim()) {
    return normalizePunctuationSpacing(cleanChunk.trimStart());
  }

  const prevEndsSpace = /\s$/.test(cleanPrev);
  const chunkStartsSpace = /^\s/.test(cleanChunk);

  let combined: string;
  if (prevEndsSpace || chunkStartsSpace) {
    combined = `${cleanPrev}${cleanChunk}`;
  } else {
    const lastChar = cleanPrev.slice(-1);
    const firstChar = cleanChunk.charAt(0);
    const needsSpace =
      // Punctuation followed by word/quote/number (avoid 3.5 or 10:30)
      (/[.?!;]/.test(lastChar) && /[A-Za-z0-9À-ỹ"'(]/.test(firstChar)) ||
      (/[,:]/.test(lastChar) && /[A-Za-zÀ-ỹ"'(]/.test(firstChar)) ||
      // Closing paren/quote followed by letter/digit
      (/[)"']/.test(lastChar) && /[A-Za-z0-9À-ỹ]/.test(firstChar)) ||
      // Lowercase letter directly glued to a capitalized new word (e.g. "examThat" -> "exam That")
      (/[a-zà-ỹ]/.test(lastChar) && /^[A-ZÀ-Ỹ][a-zà-ỹ]/.test(cleanChunk));

    combined = needsSpace ? `${cleanPrev} ${cleanChunk}` : `${cleanPrev}${cleanChunk}`;
  }

  return normalizePunctuationSpacing(combined).trimStart();
}

/**
 * Checks whether a Gemini Live modelTurn part is an internal thought or meta-reasoning leak.
 */
export function isThoughtPart(part: { thought?: boolean; text?: string } | null | undefined): boolean {
  if (!part) return true;
  if (part.thought === true) return true;
  if (typeof part.text === 'string') {
    const trimmed = part.text.trim();
    if (!trimmed) return true;
    if (sanitizeAiText(trimmed).length === 0) return true;
  }
  return false;
}
