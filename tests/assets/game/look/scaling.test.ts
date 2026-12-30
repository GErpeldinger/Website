import { expect, it } from 'vitest';
import { scaling } from '../../../../assets/game/look/scaling';

it.each([
    [0.45, ' scale(0.450)'],
    [1, ''],
    [1.38222, ' scale(1.382)'],
])('%d is "%s": nothing at the size of the art', (size, transform) => {
    expect(scaling(size)).toBe(transform);
});
