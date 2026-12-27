import { expectTypeOf, it } from 'vitest';
// Also imported for real: Stryker looks for the tests of a changed file by what they load.
import '../../../../assets/game/motor/move';
import type {
    Answer,
    Ending,
    Move,
    MoveContext,
    SteppedMove,
    TimedMove,
} from '../../../../assets/game/motor/move';
import type { moveFor } from '../../../../assets/game/motor/moves';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import type { PhysicsWorld } from '../../../../assets/game/physics/world';
import type { Outcome } from '../../../../assets/game/ports/motor';

// A move has no code: this is its contract, checked by the compiler.
it('is an ending, steps that come to one, or a time, and is what a request gives', () => {
    expectTypeOf<Move>().toEqualTypeOf<Ending | SteppedMove | TimedMove>();
    expectTypeOf<Ending>().toEqualTypeOf<Outcome | Answer>();
    expectTypeOf<SteppedMove['steps']>().toEqualTypeOf<
        Generator<void, Ending>
    >();
    expectTypeOf<ReturnType<typeof moveFor>>().toEqualTypeOf<Move>();
});

it('asks for the world and the body each time it needs them', () => {
    expectTypeOf<MoveContext['world']>().toEqualTypeOf<() => PhysicsWorld>();
    expectTypeOf<MoveContext['body']>().toEqualTypeOf<() => MonkeyBody>();
});
