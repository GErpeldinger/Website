import { describe, expect, it } from 'vitest';
import stepped from '../../../../../assets/game/activities/monkey/stepped';
import { knowing } from './acting';
import { stage } from './stage';

// What he says as he steps on these, one after the other.
const said = (rolls: number, ...steps: string[]): string[] => {
    const { events, log } = stage({ stepped }, { context: { roll: rolls } });
    for (const on of steps) {
        events.emit('monkey.stepped', { on });
    }
    return log.filter((key) => !key.includes('monkey/'));
};

describe('the monkey stepping on what is in the scene', () => {
    it('worries that the awning bends', () => {
        expect(said(0.99, 'awning')).toEqual(['awning']);
    });

    it('speaks of the car now and then only', () => {
        expect(said(0.29, 'car')).toEqual(['car']);
        expect(said(0.3, 'car')).toEqual([]);
    });

    it('says one line on the way up, whatever he steps on', () => {
        expect(said(0.29, 'car', 'car', 'awning')).toEqual(['car']);
        expect(said(0.3, 'car', 'car', 'awning')).toEqual(['awning']);
    });

    it('says nothing of the roof, nor of anything when nobody drew', () => {
        expect(said(0, 'wing', 'gable')).toEqual([]);
        expect(
            stepped.canStart(
                knowing({
                    trigger: {
                        name: 'monkey.stepped',
                        payload: { on: 'car' },
                    },
                }),
            ),
        ).toBe(false);
        expect(stepped.canStart(knowing({ roll: 0 }))).toBe(false);
    });

    it('does not speak of it again within two minutes', () => {
        const { events, log, advance } = stage(
            { stepped },
            { context: { roll: 0 } },
        );
        const count = (): number =>
            log.filter((key) => !key.includes('monkey/')).length;
        events.emit('monkey.stepped', { on: 'car' });
        advance(119_999);
        events.emit('monkey.stepped', { on: 'awning' });
        expect(count()).toBe(1);
        advance(1);
        events.emit('monkey.stepped', { on: 'awning' });
        expect(count()).toBe(2);
    });
});
