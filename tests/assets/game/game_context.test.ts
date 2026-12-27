import { describe, expect, it } from 'vitest';
import {
    wait,
    type Behaviour,
    type Context,
    type Run,
} from '../../../assets/game/brain/behaviour';
import type { GameOptions } from '../../../assets/game/game';
import type { MonkeyRequest } from '../../../assets/game/ports/monkey';
import { byId, press } from './dom';
import { play, type Playing } from './game_fixture';

// A game whose monkey has one behaviour, which never starts: it only notes what it is told.
const watch = (
    options: Partial<GameOptions> & { width?: number } = {},
): Playing & {
    // What he was told each time.
    told: Context[];
    // What he is told now.
    look: () => Context | undefined;
} => {
    const told: Context[] = [];
    const witness: Behaviour = {
        id: 'monkey/witness',
        actor: 'monkey',
        kind: 'line',
        priority: 1,
        triggers: ['tool.selected', 'visitor.idle'],
        canStart: (context) => {
            told.push(context);
            return false;
        },
        *run(): Run<MonkeyRequest> {
            yield wait(1);
        },
    };
    const playing = play({ ...options, behaviours: [witness] });
    return {
        ...playing,
        told,
        look: (): Context | undefined => {
            playing.game.events.emit('tool.selected', { tool: 'grab' });
            return told.at(-1);
        },
    };
};

describe('what the game tells his behaviours', () => {
    it.each([true, false])(
        'is the reduced motion preference: %s',
        (reducedMotion) => {
            const { look } = watch({ reducedMotion });

            expect(look()?.reducedMotion).toBe(reducedMotion);
        },
    );

    it.each([
        ['lite', 'lite'],
        ['full', 'full'],
        [undefined, 'full'],
    ] as const)('is the tier it runs at, full by default: %s', (tier, told) => {
        const { look } = watch({ tier });

        expect(look()?.deviceTier).toBe(told);
    });

    it('is the page’s width and where he stands', () => {
        const { look } = watch({ width: 900 });

        expect(look()).toMatchObject({
            pageWidth: 900,
            monkeyX: expect.closeTo(64, 0) as number,
        });
    });

    it('is what broke the page, and that it had just been whole', () => {
        const { game, run, look } = watch();
        game.setZeroGravity(true);
        game.setZeroGravity(false);
        expect(look()).toMatchObject({
            wreckedBy: 'gravity',
            wreckedAgain: false,
        });

        for (const id of [0, 1, 2]) {
            game.restore(id);
        }
        run(6);
        game.setZeroGravity(true);

        expect(look()).toMatchObject({
            wreckedBy: 'gravity',
            wreckedAgain: true,
        });
    });

    it('is whether the visitor’s silence lasts, until the next press', () => {
        const { game, told, look } = watch();

        game.events.emit('visitor.idle', undefined);
        expect(told.map(({ visitorIdle }) => visitorIdle)).toEqual([true]);
        expect(look()?.visitorIdle).toBe(true);
        press(byId('plain'), { x: 10, y: 10 });

        expect(look()?.visitorIdle).toBe(false);
    });

    it('is whose doing it is when something comes loose, by the game’s clock', () => {
        const { game, run, look } = watch();
        expect(look()?.visitorBreaking).toBe(false);

        game.events.emit('gravity.changed', { zero: false });
        expect(look()?.visitorBreaking).toBe(true);
        game.setZeroGravity(true);
        run(200);

        expect(look()?.visitorBreaking).toBe(false);
    });

    it('is how often the visitor caught a piece since each of them began', () => {
        const seen: unknown[] = [];
        const catcher: Behaviour = {
            id: 'monkey/catcher',
            actor: 'monkey',
            kind: 'line',
            priority: 1,
            triggers: ['item.caught'],
            canStart: ({ caughtSince }) => {
                seen.push(caughtSince);
                return true;
            },
            // eslint-disable-next-line require-yield -- it only looks
            *run(): Run<MonkeyRequest> {
                return;
            },
        };
        const { game } = play({ behaviours: [catcher] });

        game.events.emit('item.caught', { id: 0, kind: 'block' });
        game.events.emit('item.caught', { id: 0, kind: 'block' });

        // The first starts it, so it is the second that counts.
        expect(seen).toEqual([{}, { 'monkey/catcher': 1 }]);
    });

    it('is what the director wishes for, the page’s seed and how many times they started', () => {
        const seen: unknown[] = [];
        const probe: Behaviour = {
            id: 'monkey/probe',
            actor: 'monkey',
            kind: 'line',
            priority: 0,
            triggers: ['rebuild.requested'],
            canStart: () => true,
            // eslint-disable-next-line require-yield -- it only looks
            *run(_snapshot, act) {
                const { trigger, seed, starts } = act.context();
                seen.push([trigger?.payload, seed, starts?.['monkey/probe']]);
            },
        };
        const { game, heard } = play({
            behaviours: [probe],
            random: () => 0.25,
        });

        game.rebuild({ finale: 'bow' });
        game.rebuild();

        expect(heard('rebuild.requested')).toEqual([
            { finale: 'bow' },
            undefined,
        ]);
        expect(seen).toEqual([
            [{ finale: 'bow' }, 0.25, 1],
            [undefined, 0.25, 2],
        ]);
    });
});
