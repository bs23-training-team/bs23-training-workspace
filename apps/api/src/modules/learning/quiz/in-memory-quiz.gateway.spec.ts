import { InMemoryQuizGateway } from './in-memory-quiz.gateway.js';
import type { QuizActor, QuizView } from './quiz-gateway.port.js';

const TRAINEE: QuizActor = { userId: 'BS23001', workspaceId: 'ws1', role: 'USER' };
const OTHER_WORKSPACE: QuizActor = { userId: 'BS23001', workspaceId: 'ws2', role: 'USER' };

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

describe('InMemoryQuizGateway', () => {
    let gateway: InMemoryQuizGateway;

    beforeEach(() => {
        gateway = new InMemoryQuizGateway();
    });

    // ------------------------------------------------------------------
    // The workspace of a quiz
    // ------------------------------------------------------------------

    it('finds a quiz of the workspace it was registered in', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);

        const found = await gateway.findQuizForModule(TRAINEE, 'module-1');
        expect(found?.questionSetId).toBe('qs1');
    });

    it('does not find a quiz of another workspace', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);

        // The same trainee, in another workspace, sees no quiz of this one.
        const found = await gateway.findQuizForModule(OTHER_WORKSPACE, 'module-1');
        expect(found).toBeNull();
    });

    it('keeps two quizzes of the same id in two workspaces apart', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        gateway.registerQuiz({ ...QUIZ, title: 'Another quiz' }, OTHER_WORKSPACE.workspaceId);

        const first = await gateway.findQuizForModule(TRAINEE, 'module-1');
        const second = await gateway.findQuizForModule(OTHER_WORKSPACE, 'module-1');

        expect(first?.title).toBe('Retries quiz');
        expect(second?.title).toBe('Another quiz');
    });

    it('refuses to start an attempt of a quiz of another workspace', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);

        await expect(gateway.startAttempt(OTHER_WORKSPACE, 'qs1')).rejects.toMatchObject({
            status: 404,
        });
    });

    // ------------------------------------------------------------------
    // The workspace of an attempt
    // ------------------------------------------------------------------

    it('does not read an attempt of another workspace', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await gateway.startAttempt(TRAINEE, 'qs1');

        const found = await gateway.findAttempt(OTHER_WORKSPACE, attempt.id);
        expect(found).toBeNull();
    });

    it('does not list the attempts of another workspace', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        await gateway.startAttempt(TRAINEE, 'qs1');

        const attempts = await gateway.listAttempts(OTHER_WORKSPACE, 'qs1');
        expect(attempts).toHaveLength(0);
    });

    it('does not let another workspace hand in the answers of an attempt', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        const attempt = await gateway.startAttempt(TRAINEE, 'qs1');

        await expect(
            gateway.submitAttempt(OTHER_WORKSPACE, attempt.id, [
                { questionId: 'q1', selectedOptionId: 'o1' },
            ]),
        ).rejects.toMatchObject({ status: 404 });
    });

    it('counts the attempts of each workspace separately', async () => {
        gateway.registerQuiz(QUIZ, TRAINEE.workspaceId);
        gateway.registerQuiz(QUIZ, OTHER_WORKSPACE.workspaceId);

        await gateway.startAttempt(TRAINEE, 'qs1');
        await gateway.startAttempt(TRAINEE, 'qs1');
        await gateway.startAttempt(OTHER_WORKSPACE, 'qs1');

        // The third attempt of the first workspace is refused, while the second workspace still
        // has its own allowance.
        await expect(gateway.startAttempt(TRAINEE, 'qs1')).rejects.toMatchObject({
            status: 409,
        });
        const other = await gateway.startAttempt(OTHER_WORKSPACE, 'qs1');
        expect(other.attemptNo).toBe(2);
    });
});
