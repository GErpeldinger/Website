import type { Point } from '../events/game_events';
import {
    holdOn,
    isControl,
    pieceAt,
    scrollOffset,
    type Measured,
} from '../page/page';
import { CIGARETTE, type PhysicsWorld } from '../physics/world';
import type { InputHooks } from './input';

export interface HandOptions {
    // The page as it was last measured, and its physics.
    scene: () => {
        readonly measured: Measured;
        readonly world: Pick<
            PhysicsWorld,
            'cigaretteNear' | 'grab' | 'drag' | 'release' | 'aim'
        >;
    };
    // What a press takes of him, his cigarette or himself.
    monkey: {
        pick(
            target: Element | null,
            at?: Point,
            pointerType?: string,
        ): number | undefined;
    };
    wake: () => void;
    after: (ms: number, callback: () => void) => void;
}

// What the hand takes of the page and of what lives on it, and what it does with it.
export const handOf = ({
    scene,
    monkey,
    wake,
    after,
}: HandOptions): InputHooks => ({
    pick: (target, at, pointerType): number | undefined => {
        const { measured, world } = scene();
        const id = pieceAt(measured, target);
        if (id === undefined && isControl(target)) {
            return undefined;
        }
        // The dropped cigarette comes first: it is small, and lies over the page.
        if (at && world.cigaretteNear(at)) {
            return CIGARETTE;
        }
        // A piece in front of him in the background comes before him.
        if (id !== undefined) {
            return measured.specs[id]?.traits.grabbable ? id : undefined;
        }
        return monkey.pick(target, at, pointerType);
    },
    grab: (id, at): boolean => {
        const { measured, world } = scene();
        return world.grab(id, holdOn(measured, id, at, scrollOffset()));
    },
    drag: (to): void => {
        scene().world.drag(to);
    },
    release: (velocity): void => {
        scene().world.release(velocity);
    },
    aim: (x): void => {
        scene().world.aim(x);
    },
    wake,
    isLink: (id): boolean => scene().measured.specs[id]?.kind === 'link',
    after,
});
