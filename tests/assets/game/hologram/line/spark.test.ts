import { expect, it } from 'vitest';
import { drawSpark } from '../../../../../assets/game/hologram/line/spark';
import { tint } from '../../../../../assets/game/hologram/squirrel/pencil';
import { FakePen, type Drawn } from '../squirrel/fake_pen';

const INKS = { glow: '#ffcc00', core: '#ffffff' };
const straight = [0, 10, 20].map((x) => ({ x, y: 50, light: 1 }));
const spark = (
    points = straight,
    pixels = 1,
    dice: readonly number[] = [1],
): Drawn[] => {
    const pen = new FakePen();
    const rolls = dice.values();
    drawSpark(pen.context, points, INKS, {
        pixels,
        random: () => rolls.next().value ?? 1,
    });
    expect(pen.lineCap).toBe('round');
    // The next one to draw finds it as it was.
    expect(pen.globalAlpha).toBe(1);
    return pen.log;
};

it('is a white core in two glows, each in as many strokes as it has parts', () => {
    const drawn = spark();
    const [glow, core] = [tint(INKS.glow, 0.9), tint(INKS.core, 0.9)];
    expect(drawn.map(({ ink, wide }) => [ink, wide])).toEqual([
        [glow, 6],
        [glow, 6],
        [glow, 2.6],
        [glow, 2.6],
        [core, 1.3],
        [core, 1.3],
    ]);
});

it('jumps from one side of the wire to the other, as far as the dice say', () => {
    const pathOf = (drawn: Drawn[]): unknown =>
        drawn.slice(0, 2).map((d) => d.path);
    expect(pathOf(spark())).toEqual([
        [
            ['moveTo', 0, 53.4],
            ['lineTo', 10, 46.6],
        ],
        [
            ['moveTo', 10, 46.6],
            ['lineTo', 20, 53.4],
        ],
    ]);
    expect(pathOf(spark(straight, 1, [0, 0.5, 1]))).toEqual([
        [
            ['moveTo', 0, 50],
            ['lineTo', 10, 48.3],
        ],
        [
            ['moveTo', 10, 48.3],
            ['lineTo', 20, 53.4],
        ],
    ]);
    // Along the pole, it jumps to the left and the right.
    const up = [0, 10, 20].map((y) => ({ x: 50, y, light: 1 }));
    expect(pathOf(spark(up))).toEqual([
        [
            ['moveTo', 46.6, 0],
            ['lineTo', 53.4, 10],
        ],
        [
            ['moveTo', 53.4, 10],
            ['lineTo', 46.6, 20],
        ],
    ]);
});

it('dies away towards its tail, and behind the text', () => {
    const strong = (drawn: Drawn[]): (number | undefined)[] =>
        drawn.map((d) => d.strong);
    expect(strong(spark())).toEqual([0.175, 0.35, 0.4, 0.8, 0.5, 1]);
    const dim = straight.map((point) => ({ ...point, light: 0.5 }));
    expect(strong(spark(dim)).slice(-2)).toEqual([0.25, 0.5]);
});

it('is as thick on a sharper screen', () => {
    const [first] = spark(straight, 2);
    expect(first?.wide).toBe(12);
    expect(first?.path?.[0]).toEqual(['moveTo', 0, 56.8]);
});

it('is nothing yet at its first point', () => {
    expect(spark(straight.slice(0, 1))).toEqual([]);
});
