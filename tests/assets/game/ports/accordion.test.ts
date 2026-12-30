import { expectTypeOf, it } from 'vitest';
import type { Point } from '../../../../assets/game/events/game_events';
import type { Accordion, Reach } from '../../../../assets/game/ports/accordion';

it('is what the game asks of the row of cards, and all it can change', () => {
    expectTypeOf<keyof Accordion>().toEqualTypeOf<'seat' | 'play' | 'rest'>();
    expectTypeOf<Accordion['seat']>().toEqualTypeOf<Point | undefined>();
    expectTypeOf<Accordion['play']>().returns.toEqualTypeOf<
        Reach | undefined
    >();
    expectTypeOf<Reach>().toEqualTypeOf<{
        readonly from: number;
        readonly to: number;
        readonly watched: boolean;
    }>();
});
