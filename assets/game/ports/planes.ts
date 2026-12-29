import type { Point } from '../events/game_events';

declare module '../brain/behaviour' {
    interface ContextFields {
        // Where the airliner that crosses the sky is, on the page. Absent while there is none.
        readonly airliner: Point;
    }
}
