import { expect, it } from 'vitest';
import { atOnce } from '../../../../../assets/game/projection/at_once';
import type { Picture } from '../../../../../assets/game/projection/pen';
import { paint } from '../../../../../assets/game/projection/pixels/paint';
import type {
    Plate,
    Setting,
} from '../../../../../assets/game/projection/pixels/plate';
import { pixelOf, printOf, settingOf } from './stage';

const NONE: Picture = {
    dots: new Float32Array(),
    lines: new Float32Array(),
    hull: new Float32Array(),
};
const line = (y: number, z: number, light: number): Picture => ({
    ...NONE,
    lines: Float32Array.of(-2, y, z, 2, y, z, 1, 1, 0.5, 0, light, 1),
});
const dot = (x: number, light: number): Picture => ({
    ...NONE,
    dots: Float32Array.of(x, -0.05, 10, 3, 1, 0.5, 0, light, 1),
});
const wall = (z: number): Picture => ({
    ...NONE,
    hull: Float32Array.from(
        [
            [-2, -2],
            [2, -2],
            [2, 2],
            [-2, -2],
            [2, 2],
            [-2, 2],
        ].flatMap(([x = 0, y = 0]) => [x, y, z, 0.1, 0, 0]),
    ),
});
const paintingOf = (
    pictures: readonly Picture[],
    more: Partial<Setting> = {},
): Plate => atOnce(paint(pictures, settingOf(more)));

it('paints the parts of a scene as one: each hides what is behind it', () => {
    const [hidden, plain, shown] = [
        [line(1, 20, 0xff0000), wall(10)],
        [wall(10)],
        [line(1, 9, 0xff0000), wall(10)],
    ].map((pictures) => printOf(paintingOf(pictures)));
    expect(hidden).toBe(plain);
    expect(shown).not.toBe(plain);
});

it('lays the dots over the lines, whichever part they are in', () => {
    const over = paintingOf([dot(0.05, 0x0000ff), line(-0.05, 10, 0xff0000)]);
    const [red = 0, , blue = 0] = pixelOf(over, 40, 25);
    expect(blue).toBeGreaterThan(red);
});

it('gives the colors as a canvas takes them, to the last row', () => {
    const { view } = settingOf();
    const plate = paintingOf([line(-2.2, 10, 0xff0000)], {
        view: { ...view, spread: 0 },
    });
    expect(plate.high).toBe(50);
    // No longer multiplied by how little they cover: as bright as the light is.
    const [red = 0, green = 0, blue = 0, covers = 0] = pixelOf(plate, 30, 49);
    expect(covers).toBeLessThan(80);
    expect(Math.max(red, green, blue)).toBeGreaterThan(200);
});

it('dims behind each text', () => {
    const { view } = settingOf();
    const wide = { ...view, width: 400, center: 200, focal: 900 };
    const at = (quiet: number[], x: number): number => {
        const parts = [line(-0.222, 10, 0xff0000)];
        const plate = paintingOf(parts, { view: wide, quiet });
        return pixelOf(plate, x, 44)[3] ?? 0;
    };
    const texts = [20, 0, 40, 50, 330, 0, 40, 50];
    expect(at(texts, 40)).toBeLessThan(at([], 40) / 2);
    expect(at(texts, 350)).toBeLessThan(at([], 350) / 2);
    expect(at(texts, 200)).toBe(at([], 200));
});

it('stops for the page between its parts', () => {
    const work = paint(
        [wall(10), dot(0, 1), line(0, 9, 1)],
        settingOf({
            quiet: [0, 0, 5, 5, 0, 0, 0, 0],
            view: { ...settingOf().view, ground: 64 },
        }),
    );
    // The plate, its two texts, the beam, the wall and its rows, the dots, the lines, and what the canvas takes.
    expect([...work]).toHaveLength(2 + 1 + 32 + (2 + 8) + 1 + 1 + 2);
});
