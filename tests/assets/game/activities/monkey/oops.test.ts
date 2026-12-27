import { describe, expect, it } from 'vitest';
import oops from '../../../../../assets/game/activities/monkey/oops';
import wrecked from '../../../../../assets/game/activities/monkey/wrecked';
import { stage, type LiveContext } from './stage';

const freed = { id: 0, kind: 'block', by: 'impact' } as const;
const working: LiveContext = {
    running: ['monkey/rebuild'],
    visitorBreaking: false,
    restoredAt: 0,
    roll: 0.29,
};

describe('the monkey knocking a piece loose himself', () => {
    it('hopes nobody saw, and blames nobody', () => {
        const { events, motor, log } = stage(
            { oops, wrecked },
            { context: working },
        );

        events.emit('item.freed', freed);

        expect(log).toEqual(['+monkey/oops', 'oops', '-monkey/oops:done']);
        expect(motor.requests).toEqual([]);
    });

    it.each<[string, LiveContext]>([
        ['most of the time', { roll: 0.3 }],
        ['when nobody drew', { roll: undefined }],
        ['when the visitor may have done it', { visitorBreaking: true }],
        ['when he was not at work', { running: ['monkey/smoke'] }],
    ])('says nothing %s', (_when, over) => {
        const { events, log } = stage(
            { oops },
            { context: { ...working, ...over } },
        );

        events.emit('item.freed', freed);

        expect(log).toEqual([]);
    });

    it('says nothing of what something else broke', () => {
        const { events, log } = stage({ oops }, { context: working });

        events.emit('item.freed', { ...freed, by: 'bomb' });

        expect(log).toEqual([]);
        expect(oops.canStart({ actor: 'monkey', now: 0, ...working })).toBe(
            false,
        );
    });

    it('does not say it again within a minute', () => {
        const { events, log, advance } = stage({ oops }, { context: working });
        const said = (): number => log.filter((key) => key === 'oops').length;
        events.emit('item.freed', freed);

        advance(59_999);
        events.emit('item.freed', freed);
        expect(said()).toBe(1);

        advance(1);
        events.emit('item.freed', freed);
        expect(said()).toBe(2);
    });
});
