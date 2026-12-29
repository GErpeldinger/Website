import { expectTypeOf, it } from 'vitest';
import type { Context } from '../../../../assets/game/brain/behaviour';
import type { Point } from '../../../../assets/game/events/game_events';
import type {} from '../../../../assets/game/ports/planes';

// Its value is that of the sky (airliners.test.ts).
it('tells the behaviours where the airliner is, or nothing', () => {
    expectTypeOf<Context['airliner']>().toEqualTypeOf<Point | undefined>();
});
