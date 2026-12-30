import type { LostWay, Point } from '../events/game_events';
import type { MonkeyBody } from '../physics/monkey_body';
import type { Goal, Hold, PhysicsWorld, RoofSpot, Way } from '../physics/world';
import type { Outcome } from '../ports/motor';
import type { MoveContext } from './move';

// Along what he stands on, in his own px per step: as he walks (`walking.ts`), or on the road, at a run.
const WALK = 3;
const RUN = 6.5;
// Seated, he gets up first, for this long, in ms.
const RISES_MS = 160;
// He is on his feet again within this long, or never, in ms.
const LANDS_MS = 4000;
// He has three times what he first thought it would take, and never less than this, in ms.
const TIMES = 3;
const LEAST_MS = 10_000;
// What he goes for went elsewhere: he waits this long where he is for it to lie still again, in ms.
const PATIENCE_MS = 1200;
// It is elsewhere from this far, in px of the page.
const ELSEWHERE = 40;
// He only changes his way for one this much shorter than what is left of it.
const SHORTER = 0.75;

// He lets go within this far of where he did before: the same drop, in his own px.
const SAME_DROP = 10;

type Step = Way['steps'][number];

interface Trip {
    readonly page: PhysicsWorld;
    readonly goesOn: () => boolean;
    readonly hurries: boolean;
    // From one trip to the next he takes other ways.
    readonly mood: number;
}

type Goals = () => Goal | undefined;

// He made that move, or not, and why when it is known.
type Made = boolean | 'blocked';

// On his feet or by his hands, or, let go of in the air, by something his hands can take.
function* ready(
    { body, world, elapsed }: MoveContext,
    goesOn: () => boolean,
    catches: boolean,
): Generator<void, boolean> {
    const isReady = (): boolean =>
        body().grounded ||
        body().hanging ||
        (catches && world().climb.canSnatch);
    for (let left = LANDS_MS; !isReady(); left -= elapsed()) {
        if (left <= 0 || !goesOn()) {
            return false;
        }
        yield;
    }
    return true;
}

// Along what he stands on.
function* along(
    { body }: MoveContext,
    x: number,
    { goesOn, hurries }: Trip,
): Generator<void, Made> {
    const him = body();
    // He stops no further than this from where he is told: his hands take narrow holds from there.
    const near = 2 * him.scale;
    const side = Math.sign(x - him.position.x);
    him.goTo(
        x + side * (him.arrival - near),
        hurries && him.onFloor ? RUN : WALK,
    );
    // At a run he may go past it.
    // Stryker disable next-line ArithmeticOperator: by 1 or -1, dividing is the same
    while ((x - him.position.x) * side > near) {
        yield;
        // Off what he walked on, he starts again from where he lands.
        if (him.blocked || !goesOn()) {
            const why = him.blocked && 'blocked';
            him.halt();
            return why;
        }
        if (!him.grounded) {
            break;
        }
    }
    him.halt();
    return true;
}

// In the picture he is his own weight's: his way there is no matter of the page.
function* through(
    context: MoveContext,
    step: Extract<Step, { type: 'roof' | 'out' }>,
    trip: Trip,
): Generator<void, boolean> {
    const { outing } = context;
    if (step.type === 'roof') {
        const isThere = yield* outing.climb(
            context,
            step,
            trip.hurries ? 'run' : 'walk',
        );
        if (isThere) {
            trip.page.climb.passed(step);
        }
        return isThere;
    }
    return (yield* outing.leap(context, step)) && (yield* move(step, trip));
}

const isThrough = (
    step: Step,
): step is Extract<Step, { type: 'roof' | 'out' }> =>
    step.type === 'roof' || step.type === 'out';

function* move(step: Hold, { page, goesOn }: Trip): Generator<void, boolean> {
    // He may be on his way no more when he comes out of the picture: his whole way ends then, whatever this says.
    if (goesOn()) {
        page.climb.start(step);
        // Letting go is over at once: the engine has him fall next.
        do {
            yield;
            // A page measured again has the old one stand still, in the middle of a move.
        } while (page.climb.state === 'climbing' && goesOn());
    }
    return page.climb.state === 'done';
}

const moveOn = (
    context: MoveContext,
    step: Step,
    trip: Trip,
): Generator<void, Made> => {
    if (step.type === 'walk') {
        return along(context, step.x, trip);
    }
    return isThrough(step) ? through(context, step, trip) : move(step, trip);
};

const pointOf = (goal: Goal | undefined): Point | undefined =>
    typeof goal === 'object' && 'reach' in goal ? goal.reach : undefined;

const isElsewhere = (one: Goal | undefined, other: Goal): boolean => {
    const [from, to] = [pointOf(one), pointOf(other)];
    return (
        from !== undefined &&
        to !== undefined &&
        Math.hypot(from.x - to.x, from.y - to.y) > ELSEWHERE
    );
};

// The way he is on. He looks at the page again between two moves only, so he may be late, never wrong for
// long: he keeps his way unless it is broken, or another is much shorter.
class Plan {
    readonly #trip: Trip;
    #way: Way | undefined;
    #version: number | undefined;
    #goal: Goal | undefined;

    // Where he is on his way through the picture, if he is there.
    readonly #roof: () => RoofSpot | undefined;

    constructor(trip: Trip, roof: () => RoofSpot | undefined) {
        this.#trip = trip;
        this.#roof = roof;
    }

    // The way from here: undefined when there is none.
    read(goal: Goal): Way | undefined {
        const { climb } = this.#trip.page;
        const { version } = climb;
        const old = isElsewhere(this.#goal, goal) ? undefined : this.#way;
        if (!old || version !== this.#version) {
            const found = climb.way(goal, this.#trip, this.#roof());
            const keeps =
                old &&
                climb.isOpen(old.steps) &&
                (!found || found.seconds > old.seconds * SHORTER);
            this.#way = keeps ? old : found;
            this.#version = version;
            this.#goal = goal;
        }
        return this.#way;
    }

    // The first move of it is made. After a drop he looks again: something may have caught him on the way. And
    // off what he walked on too.
    advance({ grounded }: Pick<MonkeyBody, 'grounded'>): void {
        const [step, ...steps] = this.#way?.steps ?? [];
        const isAsPlanned =
            step?.type !== 'drop' && (step?.type !== 'walk' || grounded);
        this.#way =
            this.#way && step && isAsPlanned
                ? { steps, seconds: this.#way.seconds - step.seconds }
                : undefined;
    }
}

// Whether he drops from where he already did on this trip: a fallen piece caught him, and would again.
const circles = (scale: number): ((step: Step, at: Point) => boolean) => {
    const drops: Point[] = [];
    return ({ type }, { x, y }) => {
        if (type !== 'drop') {
            return false;
        }
        const isAgain = drops.some(
            (from) => Math.hypot(from.x - x, from.y - y) < SAME_DROP * scale,
        );
        drops.push({ x, y });
        return isAgain;
    };
};

// Waits where he is until there is something to go for again.
function* patience(
    { elapsed }: MoveContext,
    goal: Goals,
    goesOn: () => boolean,
): Generator<void, void> {
    for (
        let left = PATIENCE_MS;
        left > 0 && goal() === undefined && goesOn();
        left -= elapsed()
    ) {
        yield;
    }
}

// What he goes for now. Off the road when it goes elsewhere, he has climbed for nothing, and may wait for it
// to lie still again.
function* aim(
    context: MoveContext,
    goal: Goals,
    { page, goesOn }: Trip,
    last: Goal | undefined,
): Generator<void, Goal | undefined> {
    const now = goal();
    if (context.body().onFloor || last === undefined) {
        return now;
    }
    if (now === undefined) {
        page.quarry.miss();
        yield* patience(context, goal, goesOn);
        return goal();
    }
    if (isElsewhere(last, now)) {
        page.quarry.miss();
    }
    return now;
}

// Seated, he gets up before he goes. Whether he still can by then: the page may have been measured again.
function* rising(
    { elapsed }: MoveContext,
    rises: boolean,
    goesOn: () => boolean,
): Generator<void, boolean> {
    for (let ms = rises ? RISES_MS : 0; ms > 0; ms -= elapsed()) {
        yield;
    }
    return goesOn();
}

function* travel(
    context: MoveContext,
    goal: Goals,
    trip: Trip,
): Generator<void, 'done' | LostWay> {
    const { body, elapsed } = context;
    const { goesOn } = trip;
    const { grounded, hanging, isUp, scale } = body();
    const rises = grounded && isUp && !hanging;
    const plan = new Plan(trip, () => context.outing.roof);
    const isAgain = circles(scale);
    let left: number | undefined;
    let to: Goal | undefined;
    while (goesOn()) {
        if (!(yield* ready(context, goesOn, left === undefined))) {
            return 'taken';
        }
        to = yield* aim(context, goal, trip, to);
        if (to === undefined) {
            return 'moved';
        }
        const way = plan.read(to);
        if (!way) {
            return 'no way';
        }
        const [step] = way.steps;
        if (!step) {
            return 'done';
        }
        if (left === undefined) {
            left = Math.max(LEAST_MS, way.seconds * 1000 * TIMES);
            if (!(yield* rising(context, rises, goesOn))) {
                return 'taken';
            }
        }
        if (isAgain(step, body().position)) {
            return 'too long';
        }
        const steps = moveOn(context, step, trip);
        let part = steps.next();
        for (; !part.done; part = steps.next()) {
            yield;
            left -= elapsed();
        }
        if (part.value !== true) {
            return part.value || 'taken';
        }
        if (left <= 0) {
            return 'too long';
        }
        plan.advance(body());
    }
    return 'taken';
}

// Goes to what `goal` says, which may move, a move at a time: along what he stands on, from hold to hold, by a
// leap, onto his feet, down. It always ends, and says why when he is not there. `holds`: there, he stays by
// his hands if that is how he came.
export function* journey(
    context: MoveContext,
    goal: Goals,
    { hurries = false, holds = false } = {},
): Generator<void, Outcome> {
    const { world, body, hands } = context;
    const page = world();
    const goesOn = (): boolean =>
        world() === page &&
        !page.monkeyHeld &&
        !page.zeroGravity &&
        !body().flying &&
        hands.pieces.length === 0;
    let ended: 'done' | LostWay = 'taken';
    try {
        const mood = page.climb.mood();
        ended = yield* travel(context, goal, { page, goesOn, hurries, mood });
    } finally {
        // Cut short, or failed, he doesn't stay on the wall.
        if (ended !== 'done' || !holds) {
            page.climb.stop();
        }
    }
    if (ended === 'done') {
        context.outing.stay();
        return 'done';
    }
    page.climb.lose(ended);
    return 'failed';
}
