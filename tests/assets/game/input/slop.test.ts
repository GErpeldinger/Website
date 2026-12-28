import { expect, it } from 'vitest';
import { strayed, TOUCH_SLOP } from '../../../../assets/game/input/slop';

it('lets a finger move 10 px in a tap', () => {
    expect(TOUCH_SLOP).toBe(10);
});

it.each([
    ['stays', { x: 100, y: 200 }, false],
    ['ends 10 px away', { x: 106, y: 192 }, false],
    ['ends further', { x: 106, y: 208.1 }, true],
    ['ends further on the other side', { x: 93, y: 192 }, true],
])('tells a pointer that strayed: one that %s', (_, to, expected) => {
    expect(strayed({ x: 100, y: 200 }, to, 10)).toBe(expected);
});
