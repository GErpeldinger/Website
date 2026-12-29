import type { EventBus } from '../events/event_bus';
import type { GameEvents } from '../events/game_events';
import type { Shake } from '../page/shake';
import type { PhysicsWorld } from '../physics/world';
import data from './air_traffic.json';

export interface RumbleOptions {
    events: EventBus<GameEvents>;
    random: () => number;
    shake: Shake;
    world: () => PhysicsWorld;
}

const { shake: amount, fade, fall } = data.jet.rumble;

// What a jet does to the page: it trembles, and a piece that hangs badly may come down. One that is
// home, or planted in a side, holds. Returns what ends it.
export const rumble = ({
    events,
    random,
    shake,
    world,
}: RumbleOptions): (() => void) =>
    events.on('jet.passing', () => {
        shake.trigger(amount, fade);
        for (const { id } of world().turned()) {
            // Taken then let go of, it falls from where it hangs.
            if (random() < fall && world().take(id)) {
                world().letGo(id);
            }
        }
    });
