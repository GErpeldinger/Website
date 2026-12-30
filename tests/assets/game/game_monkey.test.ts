import { describe, expect, it } from 'vitest';
import {
    wait,
    type Behaviour,
    type Run,
} from '../../../assets/game/brain/behaviour';
import { byId, lift, move, press, select, selectAll, take } from './dom';
import { dropBlock, monkey, moved, play, start } from './game_fixture';

describe('the monkey', () => {
    it('is not on the page until the game starts', () => {
        document.body.innerHTML = '<div id="scene"><main></main></div>';

        expect(document.querySelector('.monkey')).toBeNull();
        expect(document.querySelector('.bubble')).toBeNull();
    });

    it('stands on the ground in the scene, hidden from assistive technology', () => {
        play({ settle: false });

        expect(monkey().parentElement?.id).toBe('scene');
        expect(monkey().getAttribute('aria-hidden')).toBe('true');
        expect(monkey().dataset.pose).toBe('stand');
        // 64 px from the left, his centre 35 px above the ground at 800.
        expect(monkey().style.transform).toBe(
            'translate(36.0px, 729.0px) rotate(0.000rad)',
        );
    });

    it('stands on the body of the page when it has no ground strip', () => {
        document.body.innerHTML = '<main><p data-physics="block">x</p></main>';

        start();

        expect(monkey().parentElement).toBe(document.body);
    });

    it('has a Motor on the game’s engine, and a voice', () => {
        const { game } = play();

        expect(game.engine.brain('monkey')).toBeDefined();
        expect(game.engine.motor('monkey')).toBeDefined();
        game.events.emit('line.said', {
            actor: 'monkey',
            key: 'k',
            text: 'Salut',
        });

        expect(select('#scene > .bubble').textContent).toBe('Salut');
    });

    it('speaks the lines of the page through his Brain', () => {
        const greet: Behaviour = {
            id: 'monkey/greet',
            actor: 'monkey',
            kind: 'line',
            priority: 0,
            triggers: ['bomb.placed'],
            lines: ['hello'],
            canStart: () => true,
            *run(_, act): Run {
                act.say('hello');
                yield wait(1);
            },
        };
        const { game } = play({
            behaviours: [greet],
            lines: { locale: 'en', pools: { hello: ['Hello there'] } },
        });

        game.events.emit('bomb.placed', { id: 1, at: { x: 0, y: 0 } });

        expect(select('#scene > .bubble').textContent).toBe('Hello there');
    });

    it('is told once that a visitor has come', () => {
        const heard: string[] = [];
        const listen: Behaviour = {
            id: 'monkey/listen',
            actor: 'monkey',
            kind: 'line',
            priority: 0,
            triggers: ['visitor.arrived'],
            canStart: () => true,
            // eslint-disable-next-line require-yield
            *run(): Run {
                heard.push('arrived');
            },
        };

        play({ behaviours: [listen] });

        expect(heard).toEqual(['arrived']);
    });

    it('takes part in the engine whatever the registry found', () => {
        const { game } = play();

        expect(game.engine.actors()).toEqual(['monkey']);
    });

    it('walks where the Motor is asked to, which wakes the loop, and lets it sleep after', () => {
        const { browser, run, ask } = play();
        expect(browser.pending).toBe(false);

        const outcomes = ask({ type: 'go', to: { x: 400 } });
        expect(browser.pending).toBe(true);
        run();

        expect(outcomes).toEqual(['done']);
        expect(monkey().dataset.walking).toBeUndefined();
        // His art starts 28 px left of his centre.
        expect(Math.abs(moved(monkey()).x + 28 - 400)).toBeLessThanOrEqual(10);
        expect(browser.pending).toBe(false);
    });

    it('steps while he walks, and faces the way he goes', () => {
        const { run, ask } = play();

        ask({ type: 'go', to: { x: 400 } });
        run(10);

        expect(monkey().dataset.walking).toBeDefined();
        expect(monkey().dataset.facing).toBe('right');
    });

    it('is taken with the mouse like a piece, and thrown', () => {
        const { heard, browser, run } = play();

        press(monkey(), { x: 64, y: 765, time: 0 });
        expect(heard('monkey.grabbed')).toEqual([]);
        move({ x: 80, y: 700, time: 8 });
        move({ x: 200, y: 500, time: 16 });

        expect(heard('monkey.grabbed')).toEqual([{ at: { x: 64, y: 765 } }]);
        run(30);
        expect(monkey().dataset.state).toBe('held');

        lift({ x: 200, y: 500, time: 16 });
        expect(heard('monkey.thrown')).toHaveLength(1);
        run(1);
        expect(monkey().dataset.state).toBe('free');
        run();

        expect(browser.pending).toBe(false);
        expect(heard('monkey.landed').length).toBeGreaterThan(0);
        expect(monkey().dataset.pose).toBe('stand');
    });

    it('tumbles in the air when thrown', () => {
        const { run } = play();
        take(monkey(), { x: 64, y: 765 }, { x: 400, y: 400 });
        lift({ x: 400, y: 400, time: 8 });

        run(8);

        expect(monkey().dataset.pose).toBe('tumble');
    });

    it('is put down when let go gently', () => {
        const { heard } = play();

        take(monkey(), { x: 64, y: 765 }, { x: 70, y: 760 });
        lift({ x: 70, y: 760, time: 400 });

        expect(heard('monkey.dropped')).toHaveLength(1);
    });

    it('is not taken by a click that does not move', () => {
        const { heard, browser } = play();

        press(monkey(), { x: 64, y: 765, time: 0 });
        lift({ x: 64, y: 765, time: 40 });

        expect(heard('monkey.grabbed')).toEqual([]);
        expect(browser.requested).toBe(1);
    });

    it('is the only thing a press on him takes, not the piece under the pointer', () => {
        const { heard } = play();

        take(monkey(), { x: 500, y: 300 }, { x: 600, y: 300 });

        expect(heard('item.grabbed')).toEqual([]);
        expect(heard('monkey.grabbed')).toHaveLength(1);
    });

    it('keeps his place when the page is measured again, within the new walls', () => {
        const { run, resize, ask } = play();
        ask({ type: 'go', to: { x: 400 } });
        run();
        const before = moved(monkey());

        resize({ width: 700 });
        run();

        expect(moved(monkey()).x).toBeCloseTo(before.x, 0);
        expect(moved(monkey()).y).toBeCloseTo(before.y, 0);
        expect(selectAll('svg.monkey')).toHaveLength(1);
    });

    it('is let go of when the page is measured again', () => {
        const { heard, run, resize } = play();
        take(monkey(), { x: 64, y: 765 }, { x: 100, y: 700 });
        run(2);

        resize({ width: 700 });
        run();

        expect(heard('monkey.dropped')).toHaveLength(1);
        expect(monkey().dataset.state).toBe('free');
    });

    it('looks at the pointer', () => {
        play({ settle: false });

        move({ x: 900, y: 761 });

        expect(
            selectAll('svg.monkey .pupil').map((pupil) =>
                pupil.getAttribute('transform'),
            ),
        ).toEqual(['translate(3.0 0.0)', 'translate(3.0 0.0)']);
    });

    it('does not follow the pointer with his eyes under reduced motion', () => {
        play({ reducedMotion: true });

        move({ x: 900, y: 761 });

        expect(select('svg.monkey .pupil').hasAttribute('transform')).toBe(
            false,
        );
    });

    it('goes when the game stops, picture and bubble, and nothing listens', () => {
        const { game } = play();

        game.stop();

        expect(document.querySelector('.monkey')).toBeNull();
        expect(document.querySelector('.bubble')).toBeNull();
        expect(game.engine.motor('monkey')).toBeUndefined();
    });

    it('keeps a piece he took with him, which the page can restore', () => {
        const { run, ask } = play();
        dropBlock();
        run();

        const carried = ask({ type: 'carry', piece: 0 });
        run();
        const placed = ask({ type: 'place', piece: 0 });
        run();

        expect(carried).toEqual(['done']);
        expect(placed).toEqual(['done']);
        expect(byId('block').dataset.state).toBe('pinned');
        expect(monkey().dataset.pose).toBe('stand');
    });
});
