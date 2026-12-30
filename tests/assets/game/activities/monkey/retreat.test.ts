import { describe, expect, it } from 'vitest';
import climbUp from '../../../../../assets/game/activities/monkey/climb_up';
import retreat from '../../../../../assets/game/activities/monkey/retreat';
import { stage, type LiveContext, type Stage } from './stage';

const TO = { x: 100, y: 200 };
const SITS = { type: 'pose', pose: 'perch', ms: 1000 };

const upThere = (over: LiveContext = {}): Stage & { context: LiveContext } => {
    const context: LiveContext = {
        hasCigarette: true,
        seats: [-1],
        monkeyX: 480,
        onFloor: false,
        saidHeLeaves: true,
        ...over,
    };
    const s = stage({ retreat, climb_up: climbUp }, { context });
    s.events.emit('retreat.reached', undefined);
    return { ...s, context };
};

describe('smoking in peace up there', () => {
    it('has him sit for a minute, then get down', () => {
        const { motor, advance, log } = upThere();
        expect(motor.requests).toEqual([SITS]);
        advance(60_000);
        motor.finish();
        expect(motor.requests.slice(1)).toEqual([
            { type: 'go', to: { x: 480 }, pace: 'walk', wary: true },
        ]);
        motor.finish();
        expect(log).toEqual(['+monkey/retreat', '-monkey/retreat:done']);
    });

    it.each<LiveContext>([
        { seats: [] },
        { seats: undefined },
        { hasCigarette: false },
        { hasCigarette: undefined },
    ])('is not for one with %o', (over) => {
        expect(upThere(over).log).toEqual([]);
    });

    it('ends within a second for a climb he is sent on, from where he is', () => {
        const { context, events, motor, log } = upThere();
        events.emit('climb.wished', { to: [TO] });
        expect(motor.requests).toEqual([SITS]);
        context.saidHeLeaves = false;
        motor.finish();
        expect(log.slice(1)).toEqual([
            '-monkey/retreat:done',
            '+monkey/climb_up',
        ]);
        expect(motor.requests.slice(1)).toEqual([
            { type: 'go', to: { rest: TO } },
        ]);
    });
});
