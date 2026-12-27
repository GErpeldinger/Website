import { describe, expect, it, vi } from 'vitest';
import flee from '../../../../../assets/game/activities/monkey/flee';
import hurry from '../../../../../assets/game/activities/monkey/hurry';
import pressed from '../../../../../assets/game/activities/monkey/pressed';
import rebuild from '../../../../../assets/game/activities/monkey/rebuild';
import rush from '../../../../../assets/game/activities/monkey/rush';
import { pieces, stage, type LiveContext, type Stage } from './stage';

const REBUILD = 'monkey/rebuild';

const press = ({ events }: Stage): void => {
    events.emit('rebuild.requested', undefined);
};

// A rebuild is on, and Rebuild is pressed again.
const again = (over: LiveContext = {}): { s: Stage; context: LiveContext } => {
    const context: LiveContext = {
        monkeyX: 0,
        pageWidth: 1000,
        reducedMotion: false,
        grounded: true,
        loosePieces: pieces(100, 200),
    };
    const s = stage({ rebuild, rush, pressed, flee, hurry }, { context });
    press(s);
    Object.assign(context, { running: [REBUILD] }, over);
    press(s);
    return { s, context };
};
const RUSHED = [
    '+monkey/rebuild',
    'back',
    '-monkey/rebuild:interrupted',
    '+monkey/rush',
    'rush',
];

describe('Rebuild pressed again during a rebuild', () => {
    it('makes him rush what is left, then end the rebuild as usual', () => {
        const { s, context } = again();
        expect(s.log).toEqual(RUSHED);
        expect(s.motor.requests.at(-1)).toEqual({
            type: 'carry',
            piece: 0,
            pace: 'run',
        });

        context.loosePieces = [];
        s.motor.finish('failed');

        expect(s.log.slice(RUSHED.length)).toEqual([
            '-monkey/rush:done',
            '+monkey/rebuild',
            'done',
            '-monkey/rebuild:done',
        ]);
    });

    it('leaves the finale of a whole page, even pressed while the foreman looks it over', () => {
        const context: LiveContext = {
            monkeyX: 0,
            reducedMotion: false,
            grounded: true,
            loosePieces: pieces(1, 2, 3, 4, 5, 6),
        };
        const s = stage({ rebuild, rush }, { context });
        const finished = vi.fn();
        s.events.on('rebuild.finished', finished);
        s.events.emit('rebuild.requested', { style: 'foreman' });
        s.motor.finish();
        s.motor.finish();
        expect(s.motor.requests.at(-1)).toMatchObject({ type: 'face' });
        context.running = [REBUILD];

        press(s);
        expect(s.log).toContain('+monkey/rush');
        context.loosePieces = [];
        s.motor.finish('failed');

        expect(finished).toHaveBeenCalledOnce();
    });

    it('does so in a hurried rebuild of his own too', () => {
        const { s } = again({ running: ['monkey/hurry'] });

        expect(s.log).toContain('+monkey/rush');
    });

    it('goes on after a bomb, without a word', () => {
        const { s } = again();
        s.events.emit('bomb.placed', { id: 1, at: { x: 300, y: 700 } });

        s.motor.finish();

        expect(s.log.at(-1)).toBe('+monkey/rush');
        expect(s.log.filter((key) => key === 'rush')).toHaveLength(1);
        expect(s.motor.requests.at(-1)).toMatchObject({ type: 'carry' });
    });

    it('only once: pressed a third time, he answers and nothing is queued', () => {
        const { s, context } = again();
        context.running = ['monkey/rush'];

        press(s);

        expect(s.log.slice(RUSHED.length)).toEqual([
            '+monkey/pressed',
            'rushing',
            '-monkey/pressed:done',
        ]);
        expect(s.brain.snapshot().body).toBe('monkey/rush');
    });

    it.each<[string, LiveContext]>([
        ['under reduced motion', { reducedMotion: true }],
        [
            'when motion is not known to be welcome',
            { reducedMotion: undefined },
        ],
        ['when nothing is left to pick up', { loosePieces: [] }],
        ['when he knows of no piece', { loosePieces: undefined }],
    ])('only gets an answer %s', (_when, over) => {
        const { s } = again(over);

        expect(s.log).toEqual([
            '+monkey/rebuild',
            'back',
            '+monkey/pressed',
            'rushing',
            '-monkey/pressed:done',
        ]);
        expect(s.brain.snapshot().body).toBe(REBUILD);
    });

    it('is answered once in 2 s, however often it is pressed', () => {
        const { s } = again({ reducedMotion: true });
        const answers = (): number =>
            s.log.filter((key) => key === 'rushing').length;

        s.advance(1999);
        press(s);
        expect(answers()).toBe(1);
        s.advance(1);
        press(s);
        expect(answers()).toBe(2);
    });
});

it('is neither a rush nor answered when no rebuild is on', () => {
    const { s } = again({ running: [] });

    expect(s.log).not.toContain('+monkey/rush');
    expect(s.log).not.toContain('+monkey/pressed');
});

it.each<[string, LiveContext, number]>([
    ['one lies about', {}, 1],
    ['the visitor holds it', { loosePieces: [], pieceHeld: true }, 1],
    ['the page is whole', { loosePieces: [] }, 0],
])('answers while he is super-monkey, when %s', (_when, over, answers) => {
    const { s } = again({ running: ['monkey/super'], ...over });

    expect(s.log.filter((key) => key === 'rushing')).toHaveLength(answers);
});
