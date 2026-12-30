import { describe, expect, it } from 'vitest';
import {
    wait,
    type Behaviour,
    type Context,
    type Run,
} from '../../../assets/game/brain/behaviour';
import type { GameOptions } from '../../../assets/game/game';
import type { MonkeyRequest } from '../../../assets/game/ports/monkey';
import { byId, lift, move, press, take } from './dom';
import {
    dropBlock,
    dropLink,
    monkey,
    play,
    type Playing,
} from './game_fixture';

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

    it('is the page’s width, and that he stands on its ground', () => {
        const { look } = watch({ width: 900 });

        expect(look()).toMatchObject({
            pageWidth: 900,
            monkeyX: expect.closeTo(64, 0) as number,
            monkeyTop: expect.closeTo(730, 0) as number,
            onFloor: true,
            grounded: true,
            free: true,
            facing: 'right',
            zeroGravity: false,
            inBackground: false,
            hanging: false,
            seats: [],
            perched: false,
            seated: false,
            places: [],
        });
    });

    it('is that he turned round, was lifted, and weighs nothing', () => {
        const { game, run, ask, look } = watch();
        ask({ type: 'face', direction: 'left' });
        expect(look()?.facing).toBe('left');

        take(monkey(), { x: 64, y: 765 }, { x: 400, y: 300 });
        run(60);
        expect(look()).toMatchObject({
            onFloor: false,
            grounded: false,
            free: false,
        });

        game.setZeroGravity(true);
        expect(look()?.zeroGravity).toBe(true);
    });

    it('is that he is on his feet, but on a piece and not on the floor', () => {
        const { run, look } = watch();
        dropBlock();
        run();

        take(monkey(), { x: 64, y: 765 }, { x: 500, y: 400 });
        run(60);
        lift({ x: 500, y: 400, time: 1000 });
        run();

        expect(look()).toMatchObject({ grounded: true, onFloor: false });
    });

    it('is which pieces lie about, are in a hand or fly home', () => {
        const { run, ask, look } = watch();
        expect(look()).toMatchObject({
            loosePieces: [],
            flyingPieces: [],
            pieceHeld: false,
            carrying: [],
        });

        take(byId('block'), { x: 500, y: 300 }, { x: 520, y: 300 });
        expect(look()).toMatchObject({ loosePieces: [], pieceHeld: true });
        lift({ x: 520, y: 300, time: 400 });
        dropLink();
        run();
        expect(look()?.loosePieces?.map(({ id }) => id)).toEqual([0, 2]);
        expect(look()?.pieceHeld).toBe(false);

        ask({ type: 'carry', piece: 0 });
        run();
        expect(look()?.carrying).toEqual([0]);
        ask({ type: 'send', pieces: [0], path: 'arc', gap: 0 });
        run(5);
        expect(look()).toMatchObject({ flyingPieces: [0], carrying: [] });
    });

    it('is which pieces he touches on the side of his cigarette', () => {
        const { run, ask, look } = watch();
        // Laid beside him, 100 px wide: he walks into it.
        take(byId('block'), { x: 500, y: 300 }, { x: 139, y: 770 });
        run(60);
        lift({ x: 139, y: 770, time: 3000 });
        run();
        ask({ type: 'go', to: { x: 800 } });
        run(40);
        expect(look()?.inHisWay).toEqual([]);

        ask({ type: 'lose', cause: 'hit' });
        expect(look()?.inHisWay).toEqual([0]);
    });

    it('is where his cigarette is, and whether he can get it', () => {
        const { run, ask, look } = watch();
        const inHisMouth = look();
        expect(inHisMouth?.hasCigarette).toBe(true);
        expect(inHisMouth).not.toHaveProperty('cigarette');

        ask({ type: 'lose', cause: 'hit' });
        run();
        const { cigarette = { x: 0, y: 0 }, ...lost } = look() ?? {};
        expect(lost).toMatchObject({
            hasCigarette: false,
            cigaretteHeld: false,
            cigaretteOutOfReach: false,
        });
        // On the floor, which is at 800.
        expect(cigarette.y).toBeGreaterThan(780);

        take(byId('plain'), cigarette, { x: 200, y: 780 });
        expect(look()).toMatchObject({
            cigaretteHeld: true,
            cigaretteOutOfReach: false,
        });
        move({ x: 900, y: 20, time: 16 });
        run(60);
        expect(look()).toMatchObject({
            cigaretteHeld: true,
            cigaretteOutOfReach: true,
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

    it('is whether his cigarette was taken from him twice in a minute, by the game’s clock', () => {
        const { game, run, look } = watch();
        const rob = (): unknown => {
            game.events.emit('cig.lost', {
                cause: 'taken',
                at: { x: 0, y: 0 },
            });
            game.setZeroGravity(true);
            game.setZeroGravity(false);
            return look()?.robbedAgain;
        };
        expect(rob()).toBe(false);
        run(60);
        expect(rob()).toBe(true);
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
