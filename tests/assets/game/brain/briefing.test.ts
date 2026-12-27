import { describe, expect, it, vi } from 'vitest';
import type {
    Behaviour,
    Context,
    ContextSource,
    Run,
} from '../../../../assets/game/brain/behaviour';
import {
    behaviour,
    fire,
    freed,
    saying,
    setup,
    wait,
    walk,
    type Walk,
} from './brain_fixture';

const reducedMotion: ContextSource = () => ({ reducedMotion: true });
const hijack: ContextSource = () => ({ actor: 'drone', now: 99 }) as never;

describe('the context', () => {
    it('gives the actor, the time, the trigger and the fields of the sources', () => {
        const canStart = vi.fn(() => true);
        const s = setup([behaviour('walker', { canStart })], {
            sources: [
                reducedMotion,
                // The base fields are the Brain's: a source cannot change them.
                hijack,
            ],
        });
        s.advance(300);

        fire(s);

        expect(canStart).toHaveBeenCalledExactlyOnceWith({
            actor: 'monkey',
            now: 300,
            reducedMotion: true,
            trigger: { name: 'item.freed', payload: freed },
        });
    });

    it('gives run the context it started on, and act.context() a fresh one', () => {
        const seen: Context[] = [];
        const s = setup([
            behaviour('walker', {
                *run(context, act): Run<Walk> {
                    seen.push(context);
                    yield walk(1);
                    seen.push(act.context());
                },
            }),
        ]);

        fire(s);
        s.advance(40);
        s.motor.finish();

        expect(seen.map(({ now }) => now)).toEqual([0, 40]);
        expect(seen[1]?.trigger).toEqual({
            name: 'item.freed',
            payload: freed,
        });
    });
});

describe('lines', () => {
    const talker = (key: string, extra = {}): Behaviour<Walk> =>
        behaviour('talker', {
            kind: 'line',
            lines: ['grab', 'hurt'],
            run: saying(key, wait(10)),
            ...extra,
        });

    it('say a line of the speaker, in rotation, and put it on the bus', () => {
        const s = setup([talker('grab')]);

        fire(s);
        s.advance(10);
        s.advance(2000);
        fire(s);

        expect(s.log).toEqual([
            '+talker',
            '"Put that back."',
            '-talker:done',
            '+talker',
            '"Hey!"',
        ]);
    });

    it('put the actor, the key and the text on the bus', () => {
        const s = setup([talker('hurt')]);
        const said = vi.fn();
        s.events.on('line.said', said);

        fire(s);

        expect(said).toHaveBeenCalledExactlyOnceWith(
            { actor: 'monkey', key: 'hurt', text: 'Ouch!' },
            'game',
        );
    });

    it('tell run whether the line played or the cooldown held it back', () => {
        const results: boolean[] = [];
        const s = setup([
            behaviour('talker', {
                kind: 'line',
                lines: ['grab'],
                *run(_, act): Run<Walk> {
                    results.push(act.say('grab'), act.say('grab'));
                    yield wait(1);
                },
            }),
        ]);

        fire(s);

        expect(results).toEqual([true, false]);
        expect(s.log.filter((entry) => entry.startsWith('"'))).toHaveLength(1);
    });

    it('can force a line and pass parameters', () => {
        const s = setup([
            behaviour('talker', {
                kind: 'line',
                lines: ['grab'],
                *run(_, act): Run<Walk> {
                    act.say('grab');
                    act.say('grab', {}, { force: true });
                    yield wait(1);
                },
            }),
        ]);

        fire(s);

        expect(s.log.filter((entry) => entry.startsWith('"'))).toEqual([
            '"Put that back."',
            '"Hey!"',
        ]);
    });

    it('fail for a key the behaviour did not declare', () => {
        const s = setup([talker('nope', { lines: ['grab'] })]);

        fire(s);

        expect(s.log).toEqual(['+talker', '-talker:failed']);
        expect(s.errors).toHaveLength(1);
        expect(String(s.errors[0]?.error)).toContain(
            'talker says "nope" without declaring it',
        );
    });

    it('fail for an actor with no voice', () => {
        const s = setup([talker('grab')], { voiced: false });

        fire(s);

        expect(s.log).toEqual(['+talker', '-talker:failed']);
        expect(String(s.errors[0]?.error)).toContain('monkey has no voice');
    });
});

it('lets a behaviour emit what it did, for another to start once it is over', () => {
    const s = setup([
        behaviour('worker', {
            *run(_, act): Run<Walk> {
                yield walk(1);
                act.emit('rebuild.finished', { finale: 'bow' });
            },
        }),
        behaviour('dancer', {
            triggers: ['rebuild.finished'],
            canStart: ({ trigger }) =>
                trigger?.name === 'rebuild.finished' &&
                trigger.payload.finale === 'bow',
        }),
    ]);

    fire(s);
    s.motor.finish();

    expect(s.log).toEqual(['+worker', '-worker:done', '+dancer']);
});
