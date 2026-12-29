import type { EventBus } from '../events/event_bus';
import type { GameEvents, Point } from '../events/game_events';
import type { Climb } from './climb';
import type { Grip } from './grip';
import { MONKEY, type Hand } from './hand';
import type { MonkeyBody } from './monkey_body';
import { canCatch } from './rules';

const MAX_THROW = 26;

interface Around {
    him: MonkeyBody | undefined;
    hand: Hand;
    grip: Grip;
    climb: Climb;
    events: EventBus<GameEvents>;
}

// The visitor takes him by a point of the page. The Motor hears whether he was thrown or only put down.
export const takeHim = (
    at: Point,
    { him, hand, grip, climb, events }: Around,
): boolean => {
    // Flying, he is too fast for the hand.
    if (!him || him.flying) {
        return false;
    }
    him.comeForward();
    hand.take(
        {
            id: MONKEY,
            body: him.body,
            maxThrow: MAX_THROW,
            released: (speed, thrown) => {
                if (thrown && !(canCatch(speed) && climb.canHold)) {
                    grip.open();
                    events.emit('monkey.thrown', { speed });
                } else {
                    grip.setDown();
                    events.emit('monkey.dropped', undefined);
                }
            },
        },
        at,
    );
    events.emit('monkey.grabbed', { at: { x: at.x, y: at.y } });
    return true;
};
