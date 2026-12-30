import { beforeEach, describe, expect, it } from 'vitest';
import { Clock } from '../../../../../assets/game/clock/clock';
import { Storm } from '../../../../../assets/game/hologram/line/storm';

let clock: Clock;
let storm: Storm;
let told: string[];
beforeEach(() => {
    clock = new Clock({ maxStep: 1e6 });
    told = [];
    storm = new Storm({
        clock,
        onTooMuch: (): void => {
            told.push('too much');
        },
        onQuiet: (): number => {
            told.push('quiet');
            return 2000;
        },
        onOver: (): void => {
            told.push('over');
        },
    });
});
// That many jolts, that far apart.
const jolts = (count: number, apart: number): void => {
    for (let i = 0; i < count; i += 1) {
        storm.jolt();
        clock.tick(apart);
    }
};
const passed = (ms: number): string[] => {
    told = [];
    clock.tick(ms);
    return told;
};

describe('a storm on the wire', () => {
    it('is four jolts in less than four seconds', () => {
        jolts(20, 1334);
        clock.tick(4000);
        // The first of these four is just too old.
        jolts(2, 1500);
        jolts(1, 1000);
        jolts(1, 0);
        expect(told).toEqual([]);
        expect(storm.isOn).toBe(false);
        clock.tick(4000);
        jolts(3, 1333);
        expect(told).toEqual([]);
        storm.jolt();
        expect(told).toEqual(['too much']);
        expect(storm.isOn).toBe(true);
    });

    it('is over once one has sat alone on a wire that is quiet', () => {
        jolts(4, 0);
        expect(passed(5999)).toEqual([]);
        expect(passed(1)).toEqual(['quiet']);
        // Two seconds to come, and one and a half there.
        expect(passed(3499)).toEqual([]);
        expect(storm.isOn).toBe(true);
        expect(passed(1)).toEqual(['over']);
        expect(storm.isOn).toBe(false);
        expect(clock.next()).toBeUndefined();
        // As at first.
        jolts(3, 10);
        expect(told).toEqual(['over']);
    });

    it('goes on with each jolt, which sends off those who came back', () => {
        jolts(4, 0);
        clock.tick(5000);
        storm.jolt();
        expect(told).toEqual(['too much', 'too much']);
        expect(passed(5999)).toEqual([]);
        expect(passed(1)).toEqual(['quiet']);
        clock.tick(3000);
        storm.jolt();
        expect(told).toEqual(['quiet', 'too much']);
        expect(passed(5999)).toEqual([]);
        expect(passed(1)).toEqual(['quiet']);
    });

    it('stops with the picture', () => {
        jolts(4, 0);
        storm.clear();
        expect(storm.isOn).toBe(false);
        expect(clock.next()).toBeUndefined();
        jolts(3, 0);
        expect(told).toEqual(['too much']);
    });
});
