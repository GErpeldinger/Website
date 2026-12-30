import type { Point } from '../events/game_events';

// The one rule of what a contact does to a pinned piece, whoever brings it: the speed of what
// strikes it, in pixels per step, and nothing else. Its weight is left out because what gives way is
// the pin, the same for a letter and for a long word. Measured on the real page: docs/architecture.md.

// Over it the shock is violent. The highest jump (14) and a fall down a page of 800 px (15) stay
// under it, a throw at the cap still has 20 after 700 px. A longer fall can pass it: from the top
// of a window of 1200 px, or on the way back from a throw at the cap.
const VIOLENT = 17.5;
// Under it nothing is felt: he walks at 3, and what rests on a piece barely moves.
const FELT = 4;

export type Shock = 'none' | 'bump' | 'break';

export const shockOf = ({ x, y }: Point): Shock => {
    const speed = Math.hypot(x, y);
    return speed > VIOLENT ? 'break' : speed >= FELT ? 'bump' : 'none';
};
