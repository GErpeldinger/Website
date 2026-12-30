import { describe, expect, it } from 'vitest';
import { MONKEY_HEIGHT, scaleOf } from '../../../../assets/game/physics/bodies';
import { pageOf, sizes } from './pages';

describe('the content of the page', () => {
    it.each(sizes)(
        'hangs higher over the road than he is tall at %s',
        (size) => {
            const { bounds, specs } = pageOf(size);
            const lowest = Math.max(
                ...specs.map(({ y, height }) => y + height / 2),
            );
            expect(bounds.floor - lowest).toBeGreaterThan(
                MONKEY_HEIGHT * scaleOf(bounds),
            );
        },
    );
});
