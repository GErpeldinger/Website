import { expect, it } from 'vitest';
import { arcHeight, arcTime } from '../../../../assets/game/physics/arc';

const UP = Math.sqrt((2 * 440) / 0.0015);
const DOWN = Math.sqrt((2 * 40) / 0.0015);

it('lasts as long as going 40 px over the higher end takes, up then down', () => {
    expect(arcTime(600, 200)).toBeCloseTo(UP + DOWN, 6);
    expect(arcTime(200, 600)).toBeCloseTo(UP + DOWN, 6);
    expect(arcTime(300, 300)).toBeCloseTo(2 * DOWN, 6);
});

it('leaves one end, peaks and falls into place at the other', () => {
    expect(arcHeight(600, 200, 0)).toBeCloseTo(600, 6);
    expect(arcHeight(600, 200, UP)).toBeCloseTo(160, 6);
    expect(arcHeight(600, 200, UP + 100)).toBeCloseTo(167.5, 6);
    expect(arcHeight(600, 200, UP + DOWN)).toBeCloseTo(200, 6);
});
