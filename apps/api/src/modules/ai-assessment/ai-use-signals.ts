import type { AiAssessmentAnswer, AiAssessmentQuestion, AiUseLikelihood, AiUseSignal } from '@bs23/contracts';

/** A person types about 4 to 8 characters a second when thinking; much faster than this means the text was not typed. */
const FAST_CHARS_PER_SECOND = 12;
const MIN_CHARS_FOR_SPEED = 200;

export interface MeasuredAiUse {
  signals: AiUseSignal[];
  /** 0 to 100: how strongly the measurements alone point to AI. */
  points: number;
}

/**
 * The part of the "probable use of AI" that is measured, not guessed: how fast a long answer arrived, whether text was
 * pasted, and whether the candidate left the page. This is a pure function so it is easy to test.
 */
export function measureAiUse(questions: AiAssessmentQuestion[], answers: AiAssessmentAnswer[], awayOutsideQuestions = 0): MeasuredAiUse {
  const signals: AiUseSignal[] = [];
  let points = 0;
  const label = (id: number) => `Question ${questions.findIndex((q) => q.id === id) + 1}`;
  for (const a of answers) {
    if (a.answer.length >= MIN_CHARS_FOR_SPEED && a.secondsTaken > 0 && a.answer.length / a.secondsTaken > FAST_CHARS_PER_SECOND) {
      signals.push({ source: 'measured', signal: `${label(a.questionId)}: ${a.answer.length} characters in ${a.secondsTaken} seconds, faster than typing.` });
      points += 25;
    }
    if (a.pasteCount > 0) {
      signals.push({ source: 'measured', signal: `${label(a.questionId)}: text was pasted ${a.pasteCount} time(s).` });
      points += 20;
    }
    if ((a.questionCopyCount ?? 0) > 0) {
      signals.push({ source: 'measured', signal: `${label(a.questionId)}: the question text was copied ${a.questionCopyCount} time(s), which may mean it was pasted into an AI tool.` });
      points += 15;
    }
    if (a.tabLeaveCount > 0) {
      signals.push({ source: 'measured', signal: `${label(a.questionId)}: the candidate left the page ${a.tabLeaveCount} time(s) while answering.` });
      points += 10;
    }
  }
  if (awayOutsideQuestions > 0) {
    signals.push({ source: 'measured', signal: `The candidate left the page ${awayOutsideQuestions} more time(s) when no question was open.` });
    points += Math.min(20, 5 * awayOutsideQuestions);
  }
  return { signals, points: Math.min(100, points) };
}

/** The measured points and the model's own reading (LOW/MEDIUM/HIGH) give one likelihood: the higher of the two. */
export function combineLikelihood(measuredPoints: number, model: AiUseLikelihood): AiUseLikelihood {
  const fromMeasured: AiUseLikelihood = measuredPoints >= 50 ? 'HIGH' : measuredPoints >= 20 ? 'MEDIUM' : 'LOW';
  const rank = { LOW: 0, MEDIUM: 1, HIGH: 2 } as const;
  return rank[fromMeasured] >= rank[model] ? fromMeasured : model;
}

export const AI_USE_DISCLAIMER =
  'This is an indication, not proof. Fluent people also write fluent answers. Use it to ask follow-up questions in person, not to decide alone.';

/** Always shown: how to make the next assessment harder to answer with AI. */
export const AI_USE_PROTECTIONS = [
  'Run it live (video call or in the room) and ask follow-up questions on the candidate\'s own answers.',
  'Ask for their own past work: "what went wrong in your last project and what did you change?"',
  'Use hands-on tasks on a shared screen, and ask them to explain each step while they do it.',
  'Use scenario questions with local details that are not on the internet, and change numbers every time.',
  'Set a time limit, and take the typing speed, pasting and leaving the page as signals (this page records them).',
  'Ask for a short spoken explanation of a written answer: a person who wrote it can explain it, a person who pasted it cannot.',
];
