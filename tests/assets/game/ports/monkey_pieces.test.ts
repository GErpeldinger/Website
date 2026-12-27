import { expectTypeOf, it } from 'vitest';
import type { Context } from '../../../../assets/game/brain/behaviour';
import type { MonkeyPieces } from '../../../../assets/game/ports/monkey_pieces';

// Their values are the game's (game_context.test.ts).
it('is read by the behaviours, each field absent when nothing gives it', () => {
    expectTypeOf<Pick<Context, keyof MonkeyPieces>>().toEqualTypeOf<
        Partial<MonkeyPieces>
    >();
});
