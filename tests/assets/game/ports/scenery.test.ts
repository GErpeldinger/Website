import { expectTypeOf, it } from 'vitest';
import type { Scenery } from '../../../../assets/game/ports/scenery';
import type { placeIn } from '../../../../assets/game/projection/places';

// What the scene says of a place is what the game asks for, though neither knows the other.
it('is what the projection answers', () => {
    expectTypeOf<ReturnType<typeof placeIn>>().toExtend<
        ReturnType<Scenery['place']>
    >();
});
