import { InMemoryQuizGateway } from './in-memory-quiz.gateway.js';
import { QuizGatewayError, type QuizActor, type QuizView } from './quiz-gateway.port.js';
import { QuizService } from './quiz.service.js';

const TRAINEE: QuizActor = { userId: 'BS23001', workspaceId: 'ws1', role: 'USER' };
const OTHER: QuizActor = { userId: 'BS23002', workspaceId: 'ws1', role: 'USER' };

const QUIZ: QuizView = {
    questionSetId: 'qs1',
    title: 'Retries quiz',
    moduleId: 'module-1',
    durationMin: 20,
    attemptLimit: 2,
    questions: [
        {
            id: 'q1',
            type: 'MCQ',
            text: 'What is an idempotency key for?',
            options: [
                { id: 'o1', text: 'Stopping a duplicate request' },
                { id: 'o2', text: 'Encrypting the request' },
            ],
        },
    ],
};

describe('QuizService', () => {
    let gateway: InMemoryQuizGateway;
    let service: QuizService;

    beforeEach(() => {
        gateway = new InMemoryQuizGateway();
        service = new QuizService(gateway);
    });

    // ------------------------------------------------------------------
    // The quiz of a topic
    // ------------------------------------------------------------------

    it('returns the quiz of a topic with the attempts of the trainee', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await service.startAttempt(TRAINEE, 'module-1');

        const result = await service.getTopicQuiz(TRAINEE, 'module-1');

        expect(result.quiz?.questionSetId).toBe('qs1');
        expect(result.quiz?.questions).toHaveLength(1);
        expect(result.attempts).toHaveLength(1);
        expect(result.attempts[0].id).toBe(attempt.id);
    });

    it('returns no quiz for a topic that has none', async () => {
        const result = await service.getTopicQuiz(TRAINEE, 'module-without-quiz');
        expect(result.quiz).toBeNull();
        expect(result.attempts).toHaveLength(0);
    });

    it('refuses to start an attempt of a topic that has no quiz', async () => {
        await expect(service.startAttempt(TRAINEE, 'module-without-quiz')).rejects.toThrow(
            QuizGatewayError,
        );
    });

    // ------------------------------------------------------------------
    // Attempts
    // ------------------------------------------------------------------

    it('starts an attempt for the trainee', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);

        const attempt = await service.startAttempt(TRAINEE, 'module-1');

        expect(attempt.questionSetId).toBe('qs1');
        expect(attempt.userId).toBe('BS23001');
        expect(attempt.attemptNo).toBe(1);
        expect(attempt.status).toBe('IN_PROGRESS');
        expect(attempt.finalScore).toBeNull();
    });

    it('does not let a trainee exceed the attempt limit', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        await service.startAttempt(TRAINEE, 'module-1');
        await service.startAttempt(TRAINEE, 'module-1');

        await expect(service.startAttempt(TRAINEE, 'module-1')).rejects.toThrow(
            /number of attempts/,
        );
    });

    it('counts the attempts of each trainee separately', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        await service.startAttempt(TRAINEE, 'module-1');
        await service.startAttempt(TRAINEE, 'module-1');

        const other = await service.startAttempt(OTHER, 'module-1');

        expect(other.attemptNo).toBe(1);
    });

    it('hands in the answers of an attempt', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await service.startAttempt(TRAINEE, 'module-1');

        const submitted = await service.submitAttempt(TRAINEE, attempt.id, [
            { questionId: 'q1', selectedOptionId: 'o1' },
        ]);

        expect(submitted.status).toBe('SUBMITTED');
        expect(submitted.submittedAt).not.toBeNull();
        expect(gateway.submittedAnswers(attempt.id)).toHaveLength(1);
    });

    it('does not let a trainee hand in the answers of another attempt', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await service.startAttempt(TRAINEE, 'module-1');

        await expect(
            service.submitAttempt(OTHER, attempt.id, [
                { questionId: 'q1', selectedOptionId: 'o1' },
            ]),
        ).rejects.toThrow(QuizGatewayError);
    });

    it('does not hand in an attempt twice', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await service.startAttempt(TRAINEE, 'module-1');
        await service.submitAttempt(TRAINEE, attempt.id, [
            { questionId: 'q1', selectedOptionId: 'o1' },
        ]);

        await expect(
            service.submitAttempt(TRAINEE, attempt.id, [
                { questionId: 'q1', selectedOptionId: 'o2' },
            ]),
        ).rejects.toThrow(/already been handed in/);
    });

    it('reads the status of an attempt of the trainee', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await service.startAttempt(TRAINEE, 'module-1');

        const found = await service.getAttempt(TRAINEE, attempt.id);
        expect(found?.id).toBe(attempt.id);
    });

    it('does not read the attempt of another trainee', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await service.startAttempt(TRAINEE, 'module-1');

        // The attempt is not this trainee's, so it does not exist as far as this trainee is
        // concerned: a 404, and never the attempt itself.
        await expect(service.getAttempt(OTHER, attempt.id)).rejects.toMatchObject({
            status: 404,
        });
    });

    it('reports a missing attempt as a failure rather than an empty result', async () => {
        await expect(service.getAttempt(TRAINEE, 'attempt-missing')).rejects.toMatchObject({
            status: 404,
        });
    });
});
