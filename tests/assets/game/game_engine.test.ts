import { describe, expect, it, vi } from 'vitest';
import smoke from '../../../assets/game/activities/monkey/smoke';
import {
    wait,
    type Behaviour,
    type Run,
} from '../../../assets/game/brain/behaviour';
import { Engine } from '../../../assets/game/brain/engine';
import type { Game } from '../../../assets/game/game';
import { FakeMotor } from '../../../assets/game/ports/fake_motor';
import { monkeys, play } from './game_fixture';

// A drone that flees a bomb for half a second, unless told otherwise.
const flee = (over: Partial<Behaviour> = {}): Behaviour => ({
    id: 'drone/flee',
    actor: 'drone',
    kind: 'activity',
    priority: 1,
    triggers: ['bomb.placed'],
    canStart: () => true,
    *run(): Run {
        yield wait(500);
    },
    ...over,
});

const bombPlaced = (game: Game): void => {
    game.events.emit('bomb.placed', { id: 1, at: { x: 0, y: 0 } });
};

describe('the behaviour engine', () => {
    it('is the game’s, with the actors the registry found', () => {
        const { game } = play({ behaviours: [flee()], settle: false });

        expect(game.engine).toBeInstanceOf(Engine);
        // The monkey has a body from the start, and no behaviour yet.
        expect(game.engine.actors()).toEqual(['drone', 'monkey']);
        expect(game.engine.clock.now()).toBe(0);
    });

    it('runs an attached actor on the events of the world, on the game clock', () => {
        const { game, run, heard, browser } = play({ behaviours: [flee()] });
        game.engine.attach('drone', new FakeMotor());

        game.bomb({ x: 500, y: 330 });
        expect(heard('behaviour.started')).toHaveLength(1);
        run(10);
        expect(browser.pending).toBe(true);
        run();

        expect(heard('bomb.exploded')).toHaveLength(1);
        expect(game.engine.brain('drone')?.snapshot().body).toBeUndefined();
        expect(game.engine.clock.now()).toBeGreaterThan(500);
    });

    it('starts an ambient behaviour after the idle time on a page at rest', () => {
        const { game, run, heard, browser } = play({
            behaviours: [flee({ kind: 'ambient', triggers: [] })],
            settle: false,
        });
        game.engine.attach('drone', new FakeMotor());
        game.events.emit('gravity.changed', { zero: false });
        run();
        expect(browser.pending).toBe(false);
        expect(heard('behaviour.started')).toEqual([]);

        browser.fireTimeout();

        expect(heard('behaviour.started')).toHaveLength(1);
        expect(browser.pending).toBe(true);
    });

    it('sleeps through a behaviour’s wait, which is a game timer, and wakes for it', () => {
        const { game, run, browser } = play({
            behaviours: [
                flee({
                    *run(): Run {
                        yield wait(5000);
                    },
                }),
            ],
        });
        game.engine.attach('drone', new FakeMotor());

        bombPlaced(game);
        run(200);
        expect(game.engine.busy).toBe(true);
        expect(browser.pending).toBe(false);

        browser.fireTimeout();
        run();
        expect(game.engine.busy).toBe(false);
    });

    it('lets the loop sleep through the smoke pose', () => {
        const { game, browser } = play({
            settle: false,
            behaviours: monkeys({ smoke }),
        });
        browser.frame(16);
        browser.fireTimeout();
        // The timer woke the loop; its next frame sees nothing moving and lets it sleep again.
        browser.frame(5100);

        expect(game.engine.busy).toBe(true);
        expect(browser.pending).toBe(false);
    });

    it('wakes a sleeping loop on any event, so a behaviour can start', () => {
        const { game, run, browser } = play();
        run();
        expect(browser.pending).toBe(false);

        game.events.emit('gravity.changed', { zero: false });

        expect(browser.pending).toBe(true);
    });

    it('gives an actor that speaks the lines of the page', () => {
        const { game } = play({
            behaviours: [
                flee({
                    kind: 'line',
                    lines: ['run'],
                    *run(_, act): Run {
                        act.say('run');
                        yield wait(1);
                    },
                }),
            ],
            lines: { locale: 'fr', pools: { run: ['Sauve qui peut !'] } },
        });
        const said = vi.fn();
        game.events.on('line.said', said);
        game.engine.attach('drone', new FakeMotor(), { speaks: true });

        bombPlaced(game);

        expect(said).toHaveBeenCalledExactlyOnceWith(
            { actor: 'drone', key: 'run', text: 'Sauve qui peut !' },
            'game',
        );
    });

    it('reports a behaviour that fails, and goes on', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {
            // The report is the test's subject.
        });
        const failure = new Error('boom');
        const { game } = play({
            behaviours: [
                flee({
                    // eslint-disable-next-line require-yield
                    *run(): Run {
                        throw failure;
                    },
                }),
            ],
        });
        game.engine.attach('drone', new FakeMotor());
        const ended = vi.fn();
        game.events.on('behaviour.ended', ended);

        bombPlaced(game);

        expect(error).toHaveBeenCalledExactlyOnceWith(
            'The behaviour engine failed in drone/flee.',
            failure,
        );
        expect(ended).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                actor: 'drone',
                id: 'drone/flee',
                by: 'failed',
            }),
            'game',
        );
    });

    it('stops with the game', () => {
        const { game, heard } = play({ behaviours: [flee()] });
        game.engine.attach('drone', new FakeMotor());

        game.stop();
        bombPlaced(game);

        expect(heard('behaviour.started')).toEqual([]);
    });
});
