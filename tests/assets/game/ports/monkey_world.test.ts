import { expectTypeOf, it } from 'vitest';
import type { Context } from '../../../../assets/game/brain/behaviour';
import type { MonkeyWorld } from '../../../../assets/game/ports/monkey_world';

// Their values are the game's (game_context.test.ts).
it('is read by the behaviours, each field absent when nothing gives it', () => {
    expectTypeOf<Pick<Context, keyof MonkeyWorld>>().toEqualTypeOf<
        Partial<MonkeyWorld>
    >();
});
