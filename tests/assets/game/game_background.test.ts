import { describe, expect, it } from 'vitest';
import {
    wait,
    type Behaviour,
    type Context,
    type Run,
} from '../../../assets/game/brain/behaviour';
import lazyRebuild from '../../../assets/game/activities/monkey/lazy_rebuild';
import lazyStop from '../../../assets/game/activities/monkey/lazy_stop';
import sit from '../../../assets/game/activities/monkey/sit';
import type { Game } from '../../../assets/game/game';
import type { MonkeyRequest } from '../../../assets/game/ports/monkey';
import type { Place, Scenery, Spot } from '../../../assets/game/ports/scenery';
import { byId, lift, take } from './dom';
import {
    dropBlock,
    monkey,
    monkeys,
    moved,
    play,
    type Playing,
} from './game_fixture';
import { ROOFS } from './physics/roofs';

// A bench over the ground at (300, 700), where he is half his size.
const benchAt = (x: number, y = 700): Scenery => ({
    names: ['bench'],
    scale: 1,
    place: () => ({
        length: 100,
        at: () => ({ x, y: 750, size: 0.5, z: 100 }),
        rest: { x, y, size: 0.5, z: 100 },
        pose: 'sit',
    }),
    hiddenAt: () => [],
});

// What his behaviours are told now.
const contextOf = (game: Game): Context => {
    const told = seen.splice(0);
    game.events.emit('tool.selected', { tool: 'grab' });
    return seen.at(-1) ?? told.at(-1) ?? { actor: 'nobody', now: 0 };
};
const seen: Context[] = [];
const witness: Behaviour = {
    id: 'monkey/witness',
    actor: 'monkey',
    kind: 'line',
    priority: 1,
    triggers: ['tool.selected'],
    canStart: (context) => {
        seen.push(context);
        return false;
    },
    *run(): Run<MonkeyRequest> {
        yield wait(1);
    },
};

const seated = (x = 300, y?: number): Playing => {
    const playing = play({ behaviours: [witness] });
    playing.game.showScenery(benchAt(x, y));
    const outcomes = playing.ask({ type: 'visit', place: 'bench' });
    playing.run();
    expect(outcomes).toEqual(['done']);
    return playing;
};

describe('the background', () => {
    it('is told to his behaviours: its places, and that he sits in it', () => {
        const { game } = seated();
        expect(contextOf(game)).toMatchObject({
            places: ['bench'],
            inBackground: true,
            seated: true,
        });

        game.showScenery(undefined);
        expect(contextOf(game).places).toEqual([]);
    });

    it('says where he is in it, on the page', () => {
        expect(play().game.monkeyInPicture).toBeUndefined();
        const { game } = seated();
        const { x = NaN, y = NaN } = game.monkeyInPicture ?? {};
        expect(Math.abs(x - 300)).toBeLessThan(40);
        expect(y).toBeGreaterThan(0);
    });

    it('lets the loop sleep once he is seated in it', () => {
        const { browser } = seated();

        expect(browser.pending).toBe(false);
        expect(monkey().dataset).toMatchObject({ plane: 'back', pose: 'sit' });
    });

    it('drops him to the ground when it goes, though the loop slept', () => {
        const { browser, game, run } = seated();

        game.showScenery(undefined);
        expect(browser.pending).toBe(true);
        run();

        expect(monkey().dataset).toMatchObject({
            plane: 'front',
            pose: 'stand',
        });
        expect(monkey().style.transform).not.toContain('scale');
        expect(moved(monkey()).y).toBeCloseTo(729, 0);
    });

    it('keeps him while the page is measured again, where the picture then shows the place', () => {
        const { game, run, resize } = seated();
        game.showScenery(benchAt(200));
        resize({ width: 700 });
        run();

        expect(monkey().dataset).toMatchObject({ plane: 'back', pose: 'sit' });
        expect(moved(monkey()).x).toBeCloseTo(172, 0);
    });

    it('lets him be taken by a press where he is, through the content', () => {
        const { heard, run } = seated();
        // His centre: 12 px of his legs hang, and he is half his size.
        take(byId('plain'), { x: 300, y: 688 }, { x: 320, y: 600 });
        run(60);

        expect(heard('monkey.grabbed')).toHaveLength(1);
        expect(monkey().dataset).toMatchObject({
            plane: 'front',
            state: 'held',
        });
        lift({ x: 320, y: 600, time: 2000 });
        run();
        expect(moved(monkey()).y).toBeCloseTo(729, 0);
    });

    it.each([
        ['a link', '<a href="#y"><b id="over">x</b></a>'],
        ['a button', '<button><b id="over">x</b></button>'],
        ['the dock', '<aside data-out-of-play><b id="over">x</b></aside>'],
    ])('leaves a press on %s over him to it', (_what, html) => {
        const { heard } = seated();
        byId('plain').insertAdjacentHTML('afterend', html);
        take(byId('over'), { x: 300, y: 688 }, { x: 320, y: 600 });

        expect(heard('monkey.grabbed')).toHaveLength(0);
    });

    it('gives a piece in front of him to the hand before him', () => {
        const { heard } = seated(500, 612);
        take(byId('link'), { x: 500, y: 600 }, { x: 520, y: 600 });

        expect(heard('item.grabbed')).toHaveLength(1);
        expect(heard('monkey.grabbed')).toHaveLength(0);
    });

    it('gives him its roofs to stay on, as long as it is there', () => {
        const { game } = play();
        const without = game.perches;
        game.showScenery({ ...benchAt(300), roofs: ROOFS });
        expect(game.perches.length).toBeGreaterThan(without.length);
        game.showScenery(undefined);
        expect(game.perches).toEqual(without);
    });

    it('is no longer shown to a stopped game', () => {
        const { game } = seated();
        game.stop();

        game.showScenery(undefined);

        expect(document.querySelector('.monkey')).toBeNull();
    });
});

// The real behaviours, on the real body: he sits down by himself, a long way off.
describe('his rest', () => {
    const resting = (): Playing => {
        const playing = play({
            behaviours: monkeys({
                sit,
                lazy_rebuild: lazyRebuild,
                lazy_stop: lazyStop,
            }),
        });
        playing.game.showScenery({
            names: ['armchair'],
            scale: 1,
            place: (): Place => ({
                length: 600,
                at: (part): Spot => ({
                    x: 300,
                    y: 800 - part * 100,
                    size: 1 - part / 2,
                    z: 0,
                }),
                rest: { x: 300, y: 690, size: 0.5, z: 0 },
                pose: 'sit',
            }),
            hiddenAt: () => [],
        });
        playing.game.events.emit('chores.finished', undefined);
        playing.run();
        expect(monkey().dataset.pose).toBe('sit');
        return playing;
    };
    // The timers the loop sleeps to, until `done`.
    const sleepUntil = (
        { browser, run }: Playing,
        done: () => boolean,
    ): void => {
        for (let i = 0; i < 400 && !done(); i++) {
            browser.fireTimeout();
            run(1);
        }
        expect(done()).toBe(true);
    };
    const seatedNow = (): boolean => monkey().dataset.pose === 'sit';

    it.each([
        ['on his way back', 25],
        ['as he gets up', 3],
    ])('never leaves him in the garden, stopped %s', (_when, after) => {
        const playing = resting();
        const { run } = playing;
        dropBlock();
        run();
        sleepUntil(playing, () =>
            document.body.textContent.includes('lazyBack'),
        );
        run(after);
        expect(monkey().dataset.plane).toBe('back');
        const at = moved(byId('block'));
        take(
            byId('block'),
            { x: 500 + at.x, y: 300 + at.y },
            { x: 520, y: 300 },
        );
        run(10);
        lift({ x: 520, y: 300, time: 400 });
        // Before the silence that has him tidy up again.
        run(600);

        expect(monkey().dataset.plane).toBe('front');
        expect(moved(monkey()).y).toBeCloseTo(729, 0);
    });

    it('never leaves him in the garden once it has lasted long enough', () => {
        const playing = resting();
        sleepUntil(playing, () => !seatedNow());
        playing.ask({ type: 'mood', mood: 'cross', ms: 100 });
        playing.run(600);

        expect(monkey().dataset.plane).toBe('front');
    });
});
