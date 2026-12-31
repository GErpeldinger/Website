import { describe, expect, it } from 'vitest';
import { looks } from '../../../../../assets/game/projection/looks';
import { paintBeam } from '../../../../../assets/game/projection/pixels/beam';
import type {
    Plate,
    Setting,
} from '../../../../../assets/game/projection/pixels/plate';
import { litOn, painted, pixelOf, printOf, settingOf } from './stage';

const { view } = settingOf();
const BIG = {
    ...view,
    width: 420,
    height: 300,
    ground: 260,
    lens: [200, 20] as const,
};
const beamOn = (
    more: Partial<Setting> = {},
    before?: (plate: Plate) => void,
): Plate => {
    const setting = settingOf({ view: BIG, ...more });
    return painted(setting, (plate) => paintBeam(plate, setting), before);
};
// The mean of a color in a square of 20 px.
const meanOf = (
    plate: Plate,
    x: number,
    y: number,
    channel: number,
): number => {
    let sum = 0;
    for (let row = y; row < y + 20; row += 1) {
        for (let col = x; col < x + 20; col += 1) {
            sum += pixelOf(plate, col, row)[channel] ?? 0;
        }
    }
    return sum / 400;
};

describe('the beam', () => {
    it('leaves the lens, and dims away from it, in its cone alone', () => {
        const plate = beamOn();
        const down = [22, 60, 120, 200].map((y) => meanOf(plate, 190, y, 2));
        expect(down).toEqual(down.toSorted((a, b) => b - a));
        expect(down[0]).toBeGreaterThan(100);
        expect(down[3]).toBeGreaterThan(5);
        expect(meanOf(plate, 0, 60, 2)).toBeLessThan(1);
        expect(meanOf(plate, 400, 60, 2)).toBeLessThan(1);
        expect(meanOf(plate, 190, 0, 2)).toBeGreaterThan(20);
        // The sky stays dark behind it at night.
        expect(litOn(plate).length).toBeLessThan(plate.wide * plate.high);
    });

    it('has a haze behind the picture by day, green on the lawn', () => {
        const [day, night] = [looks.day, looks.night].map((look) =>
            beamOn({ look }),
        ) as [Plate, Plate];
        expect(meanOf(day, 190, 150, 3)).toBeGreaterThan(120);
        expect(meanOf(night, 190, 150, 3)).toBeLessThan(60);
        const share = (y: number): number =>
            meanOf(day, 190, y, 1) / meanOf(day, 190, y, 2);
        expect(share(236)).toBeGreaterThan(share(150) * 1.3);
        const dusk = beamOn({ look: looks.dusk });
        expect(meanOf(dusk, 190, 236, 1)).toBeLessThan(
            meanOf(dusk, 190, 236, 2),
        );
    });

    it('dims behind the text', () => {
        const calm = beamOn({}, (plate) => {
            plate.quiet.fill(0.3);
        });
        const ratio = meanOf(calm, 190, 100, 2) / meanOf(beamOn(), 190, 100, 2);
        // By 0.6 of what the text takes, and its dust more.
        expect(ratio).toBeGreaterThan(0.3);
        expect(ratio).toBeLessThan(0.65);
    });

    it('is drawn the same each time', () => {
        expect(printOf(beamOn())).toBe(printOf(beamOn()));
    });

    it('keeps its picture settled', () => {
        const text = (plate: Plate): void => {
            plate.quiet.fill(0.5, 0, plate.wide * 90);
        };
        expect(
            Object.values(looks).flatMap((look) =>
                [1, 1.5].map((pixels) =>
                    printOf(beamOn({ look, pixels }, text)),
                ),
            ),
        ).toMatchSnapshot();
        expect(
            [0.3, 1.2].map((spread) =>
                printOf(beamOn({ view: { ...BIG, spread } })),
            ),
        ).toMatchSnapshot();
    });

    it('stops for the page each two rows', () => {
        const setting = settingOf({ view: { ...view, ground: 51 } });
        let pauses = 0;
        painted(setting, function* (plate) {
            for (const pause of paintBeam(plate, setting)) {
                pauses += 1;
                yield pause;
            }
        });
        expect(pauses).toBe(25);
    });
});
