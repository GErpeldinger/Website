import { atOnce } from '../../../../../assets/game/projection/at_once';
import { looks } from '../../../../../assets/game/projection/looks';
import {
    lensOf,
    type Lens,
} from '../../../../../assets/game/projection/pixels/lens';
import {
    Plate,
    type Setting,
} from '../../../../../assets/game/projection/pixels/plate';

// What the tests of the painting share: a small page, 80 by 60 px down to its road at 50, and a camera at the
// height of its horizon that sees 10 px for one metre at 10 m.
export const settingOf = (more: Partial<Setting> = {}): Setting => ({
    view: {
        width: 80,
        height: 60,
        ground: 50,
        center: 40,
        horizon: 25,
        focal: 100,
        base: 50,
        grain: 1,
        density: 1,
        narrow: false,
        quiet: 0.3,
        lens: [40, 6],
        spread: 0.7,
        drone: { x: 40, y: 4, size: 12 },
    },
    camera: { eye: [0, 0, 0], yaw: 0, focus: 10 },
    look: looks.night,
    quiet: [],
    pixels: 1,
    ...more,
});

export const lensFor = ({ camera, view, pixels }: Setting): Lens =>
    lensOf(camera, view, pixels);

// The plate after some work, which has to stop now and then.
export const painted = (
    setting: Setting,
    work: (plate: Plate, lens: Lens) => Generator<void>,
    before: (plate: Plate) => void = (): void => undefined,
): Plate => {
    const plate = new Plate(setting);
    before(plate);
    atOnce(work(plate, lensFor(setting)));
    return plate;
};

export const pixelOf = (plate: Plate, x: number, y: number): number[] => {
    const at = (y * plate.wide + x) * 4;
    return [...plate.bytes.slice(at, at + 4)];
};

// Which pixels have some light, as x and y.
export const litOn = (plate: Plate): [x: number, y: number][] =>
    Array.from({ length: plate.wide * plate.high }, (_, i) => i)
        .filter((i) => plate.bytes.slice(i * 4, i * 4 + 4).some(Boolean))
        .map((i) => [i % plate.wide, Math.floor(i / plate.wide)]);

// A sum that any change to one byte moves. The pictures were compared with the hologram's by eye and by their
// colors: a print that changes means comparing them again.
export const printOf = ({ bytes }: Plate): string => {
    let sum = 0;
    for (const value of bytes) {
        sum = (Math.imul(sum, 31) + value) | 0;
    }
    return (sum >>> 0).toString(16);
};
