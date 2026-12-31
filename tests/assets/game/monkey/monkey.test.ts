import { Body } from 'matter-js';
import { describe, expect, it, onTestFinished, vi, type Mock } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    Box,
    GameEvents,
    Point,
} from '../../../../assets/game/events/game_events';
import { Monkey } from '../../../../assets/game/monkey/monkey';
import type { MonkeyBody } from '../../../../assets/game/physics/monkey_body';
import {
    MONKEY,
    PhysicsWorld,
    SMOKED,
    STEP,
} from '../../../../assets/game/physics/world';
import type { Scenery, Spot } from '../../../../assets/game/ports/scenery';
import { pass } from '../clock/pass';
import { move, rect, select } from '../dom';
import { bubbleIn } from '../voice/bubble';

interface Options {
    reducedMotion?: boolean;
    scroll?: () => Point;
    scale?: number;
    scenery?: Scenery;
}

interface Harness {
    monkey: Monkey;
    host: HTMLElement;
    events: EventBus<GameEvents>;
    clock: Clock;
    abort: AbortController;
    world: PhysicsWorld;
    body: MonkeyBody;
    viewport: Box;
    wake: Mock;
    bubble: () => HTMLElement;
    say: (text: string, actor?: string) => void;
    wait: (ms: number) => void;
    pupils: () => (string | null)[];
}

const setup = ({
    reducedMotion = false,
    scroll,
    scale = 1,
    scenery,
}: Options = {}): Harness => {
    const host = document.createElement('div');
    const events = new EventBus<GameEvents>();
    const clock = new Clock();
    const abort = new AbortController();
    onTestFinished(() => {
        abort.abort();
    });
    const world = new PhysicsWorld({ width: 1000, floor: 700, scale }, [], {
        events,
        clock,
        random: (): number => 0.5,
        calm: false,
        tall: true,
    });
    const body = world.addMonkey(300);
    const viewport: Box = { x: 0, y: 0, width: 1000, height: 800 };
    const wake = vi.fn();
    const monkey = new Monkey({
        host,
        world: (): PhysicsWorld => world,
        body: (): MonkeyBody => body,
        events,
        clock,
        signal: abort.signal,
        reducedMotion,
        mostFlying: Infinity,
        viewport: (): Box => viewport,
        wake,
        scroll,
        scenery: (): Scenery | undefined => scenery,
    });
    const bubble = (): HTMLElement => bubbleIn(host);
    bubble();
    const say = (text: string, actor = 'monkey'): void => {
        events.emit('line.said', { actor, key: 'k', text });
    };
    const pupils = (): (string | null)[] =>
        [...host.querySelectorAll('.pupil')].map((pupil) =>
            pupil.getAttribute('transform'),
        );
    return {
        monkey,
        host,
        events,
        clock,
        abort,
        world,
        body,
        viewport,
        wake,
        bubble,
        say,
        wait: (ms): void => {
            pass(clock, ms);
        },
        pupils,
    };
};

describe('the monkey', () => {
    it('puts his picture and his bubble into the scene', () => {
        const { host, monkey } = setup();

        expect(host.querySelector('.monkey')).toBe(monkey.look.element);
        expect(host.querySelectorAll('.bubble')).toHaveLength(1);
    });

    it('is placed where his body is, each frame', () => {
        const { monkey, body } = setup();

        monkey.step(0);

        expect(monkey.look.element.style.transform).toBe(
            `translate(${(body.position.x - 28).toFixed(1)}px, ${(body.position.y - 36).toFixed(1)}px) rotate(0.000rad)`,
        );
    });

    it('has a Motor that asks for the loop while it has requests to follow', () => {
        const { monkey } = setup();
        expect(monkey.busy).toBe(false);

        monkey.motor.perform(
            { type: 'go', to: { x: 600 } },
            () => undefined,
            'body',
        );

        expect(monkey.busy).toBe(true);
    });

    it('has a Motor that wakes the loop, and draws what it is told', () => {
        const { monkey, wake } = setup();

        monkey.motor.perform(
            { type: 'mood', mood: 'proud' },
            () => undefined,
            'body',
        );

        expect(wake).toHaveBeenCalledTimes(1);
        expect(monkey.look.element.dataset.mood).toBe('proud');
    });

    it('is stepped by the Motor each frame, which tells the Look', () => {
        const { monkey } = setup();
        monkey.motor.perform(
            { type: 'face', direction: 'left' },
            () => undefined,
            'body',
        );
        monkey.look.show({
            pose: 'stand',
            mood: 'calm',
            facing: 'right',
            gait: undefined,
            held: false,
            behind: false,
            cigarette: 'lit',
        });

        monkey.step(STEP);

        expect(monkey.look.element.dataset.facing).toBe('left');
    });
});

describe('what he says', () => {
    it('shows his lines in the bubble, above him', () => {
        const { monkey, bubble, say } = setup();
        monkey.step(0);

        say('Salut');

        expect(bubble().textContent).toBe('Salut');
        expect(bubble().style.transform).not.toBe('');
    });

    it('keeps the bubble above him as he moves', () => {
        const { monkey, bubble, say, body } = setup();
        say('Salut');
        const before = bubble().style.transform;

        Body.setPosition(body.body, { x: 700, y: 665 });
        monkey.step(STEP);

        expect(bubble().style.transform).not.toBe(before);
    });

    it('brings the bubble down with him when he sits', () => {
        const { monkey, bubble, say } = setup();
        say('Salut');
        monkey.look.show({
            pose: 'perch',
            mood: 'calm',
            facing: 'right',
            gait: undefined,
            held: false,
            behind: false,
            cigarette: 'lit',
            sink: 4,
        });

        // The scroll places it again without asking the Motor.
        window.dispatchEvent(new Event('scroll'));

        expect(bubble().style.translate).toBe(
            `0px ${monkey.look.drop.toFixed(1)}px`,
        );
        expect(monkey.look.drop).toBeGreaterThan(4);
    });

    it('ignores what the others say', () => {
        const { bubble, say, monkey } = setup();

        say('Bzzz', 'drone');

        expect(bubble().textContent).toBe('');
        expect(monkey.look.element.dataset.pose).toBe('stand');
    });

    it('talks while he says it, for as long as the line takes', () => {
        const { monkey, say, wait } = setup();

        say('Salut');

        expect(monkey.look.element.dataset.pose).toBe('talk');
        // 600 ms and 40 ms a character: 5 characters make 800 ms.
        wait(799);
        expect(monkey.look.element.dataset.pose).toBe('talk');
        wait(1);
        expect(monkey.look.element.dataset.pose).toBe('stand');
    });

    it('is done talking before the bubble of a long line goes', () => {
        const { monkey, say, wait } = setup();

        say('x'.repeat(200));

        wait(8599);
        expect(monkey.look.element.dataset.pose).toBe('talk');
        wait(1);
        expect(monkey.look.element.dataset.pose).toBe('stand');
    });

    it('stops talking, and drawing, when he is stopped', () => {
        const { monkey, host, say } = setup();

        monkey.stop();
        say('Salut');

        expect(host.querySelector('.monkey')).toBeNull();
        expect(host.querySelector('.bubble')).toBeNull();
        expect(monkey.look.element.dataset.pose).toBe('stand');
    });
});

describe('his eyes', () => {
    it('follow the pointer, on the page', () => {
        const { monkey, pupils } = setup();
        monkey.step(0);

        move({ x: 900, y: 665 });

        expect(pupils()).toEqual(['translate(3.0 0.0)', 'translate(3.0 0.0)']);
    });

    it('count the scroll, so that the pointer is where it is on the page', () => {
        const { monkey, pupils } = setup({
            scroll: () => ({ x: 0, y: 1000 }),
        });
        monkey.step(0);

        move({ x: 300, y: 0 });

        expect(pupils()).toEqual(['translate(0.0 3.0)', 'translate(0.0 3.0)']);
    });

    it('read the real scroll of the window by default', () => {
        const { monkey, pupils } = setup();
        monkey.step(0);
        vi.spyOn(window, 'scrollX', 'get').mockReturnValue(600);
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(0);

        move({ x: 300, y: 661 });

        expect(pupils()).toEqual(['translate(3.0 0.0)', 'translate(3.0 0.0)']);
    });

    it('stay still under reduced motion', () => {
        const { monkey, pupils } = setup({ reducedMotion: true });
        monkey.step(0);

        move({ x: 900, y: 665 });

        expect(pupils()).toEqual([null, null]);
    });

    it('stop following when the game stops', () => {
        const { monkey, abort, pupils } = setup();
        monkey.step(0);
        abort.abort();

        move({ x: 900, y: 665 });

        expect(pupils()).toEqual([null, null]);
    });
});

describe('half as big again', () => {
    it('is drawn so, and his bubble stands off him', () => {
        const { monkey, bubble, say } = setup({ scale: 1.5 });
        monkey.step(0);
        say('Salut');

        // His centre is at 647.5.
        expect(monkey.look.element.style.transform).toBe(
            'translate(272.0px, 611.5px) rotate(0.000rad) scale(1.500)',
        );
        expect(bubble().style.transform).toBe('translate(250.0px, 542.0px)');
    });

    it('comes down by as much more as he sits, his bubble too', () => {
        const { monkey, bubble, say } = setup({ scale: 1.5 });
        vi.spyOn(monkey.look, 'drop', 'get').mockReturnValue(10);
        monkey.step(0);
        say('Salut');

        expect(bubble().style.translate).toBe('0px 15.0px');
    });

    it('is under a press on as much more of him in the background', () => {
        const { monkey, body, host } = setup({ scale: 1.5 });
        const at = (x: number, y: number): boolean =>
            monkey.pick(host, { x, y }) === MONKEY;
        // 48 by 84 px, his centre at 500.
        body.recede({ x: 300, y: 542 }, 0.8);
        expect([at(324, 500), at(325, 500)]).toEqual([true, false]);
        expect([at(300, 542), at(300, 543)]).toEqual([true, false]);
    });
});

describe('in the background', () => {
    it('is drawn as small as he is there, his bubble nearer his head', () => {
        const { monkey, bubble, say, body } = setup();
        body.recede({ x: 300, y: 565 }, 0.5);
        monkey.step(0);
        say('Salut');

        // His centre is at 547.5, and his head half as far over it.
        expect(monkey.look.element.style.transform).toBe(
            'translate(272.0px, 511.5px) rotate(0.000rad) scale(0.500)',
        );
        expect(bubble().style.transform).toBe('translate(250.0px, 477.0px)');
    });

    it('is under a press near him, though the content is over him', () => {
        const { monkey, body, host } = setup();
        const at = (x: number, y: number): boolean =>
            monkey.pick(host, { x, y }) === MONKEY;
        expect(at(300, 665)).toBe(false);

        body.recede({ x: 300, y: 508.75 }, 0.25);
        // His centre is at 500, and he is smaller than a finger.
        expect([at(278, 500), at(322, 500)]).toEqual([true, true]);
        expect([at(277, 500), at(323, 500)]).toEqual([false, false]);
        expect([at(300, 478), at(300, 522)]).toEqual([true, true]);
        expect([at(300, 477), at(300, 523)]).toEqual([false, false]);
        expect(monkey.pick(host)).toBeUndefined();
        expect(monkey.pick(monkey.look.element)).toBe(MONKEY);

        // Nearly his own size: 38 by 66.5 px.
        body.recede({ x: 300, y: 533.25 }, 0.95);
        expect([at(300, 467), at(300, 533)]).toEqual([true, true]);
        expect([at(300, 466), at(300, 534)]).toEqual([false, false]);
        body.recede({ x: 300, y: 570 }, 2);
        expect([at(260, 500), at(259, 500)]).toEqual([true, false]);
    });

    it('is not under a press on what is in front of him there', () => {
        // From x = 310 on, whatever he does.
        const { monkey, host, world, body } = setup({
            scenery: {
                names: ['bench'],
                scale: 1,
                place: () => ({
                    length: 100,
                    at: (): Spot => ({ x: 300, y: 600, size: 0.5, z: 100 }),
                    rest: { x: 300, y: 600, size: 0.5, z: 100 },
                    pose: 'sit',
                }),
                hiddenAt: () => [
                    [
                        { x: 310, y: 0 },
                        { x: 900, y: 0 },
                        { x: 900, y: 595 },
                        { x: 310, y: 595 },
                    ],
                ],
            },
        });
        monkey.motor.perform(
            { type: 'visit', place: 'bench' },
            () => undefined,
            'body',
        );
        for (let step = 0; step < 90; step++) {
            world.step(STEP);
            monkey.step(STEP);
        }
        const { x, y } = body.position;
        expect(body.away).toBe(true);
        expect([x, y < 600]).toEqual([300, true]);
        const at = (across: number, down = y): boolean =>
            monkey.pick(host, { x: across, y: down }) === MONKEY;
        expect([at(309), at(311)]).toEqual([true, false]);
        // Under it, he shows again.
        expect([at(311, 594), at(311, 596)]).toEqual([false, true]);
        // What is drawn of him is his, even so.
        expect(monkey.pick(monkey.look.element, { x: 311, y })).toBe(MONKEY);
    });
});

describe('his cigarette', () => {
    it('is what a press on its grip takes, and he what any other does', () => {
        const { monkey } = setup();
        const on = (part: string): number | undefined =>
            monkey.pick(select(part, monkey.look.element), { x: 300, y: 665 });

        expect(on('.cig-grip')).toBe(SMOKED);
        expect(on('.face')).toBe(MONKEY);
    });

    it('is out of a finger’s reach: it takes him', () => {
        const { monkey } = setup();
        const grip = select('.cig-grip', monkey.look.element);
        const at = { x: 300, y: 665 };

        expect(monkey.pick(grip, at, 'touch')).toBe(MONKEY);
        expect(monkey.pick(grip, at, 'mouse')).toBe(SMOKED);
        expect(monkey.pick(grip, at, 'pen')).toBe(SMOKED);
    });

    it('is where it is drawn, on the page', () => {
        const { monkey } = setup({ scroll: () => ({ x: 7, y: 1000 }) });
        expect(monkey.cigarette).toBeUndefined();

        for (const part of ['.cig .paper', '.cig .filter']) {
            select(part, monkey.look.element).getBoundingClientRect =
                (): DOMRect => rect(94, 48, 12, 4);
        }

        expect(monkey.cigarette).toEqual({ x: 107, y: 1050, angle: 0 });
    });
});

describe('the bubble in the viewport', () => {
    it('is placed again when the page scrolls', () => {
        const { monkey, bubble, say, viewport } = setup();
        monkey.step(0);
        say('Salut');
        expect(bubble().style.transform).toBe('translate(250.0px, 577.0px)');

        viewport.y = 600;
        window.dispatchEvent(new Event('scroll'));

        // Beside him: over him, it would be on his face.
        expect(bubble().style.transform).toBe('translate(334.0px, 650.0px)');
    });

    it('is placed again when the window is resized', () => {
        const { monkey, bubble, say, viewport } = setup();
        monkey.step(0);
        say('Salut');

        viewport.x = 300;
        window.dispatchEvent(new Event('resize'));

        expect(bubble().style.transform).toBe('translate(308.0px, 577.0px)');

        // The bubble grew: only a resize measures it again.
        const element = bubble();
        Object.defineProperty(element, 'offsetWidth', { value: 400 });
        window.dispatchEvent(new Event('scroll'));
        expect(element.style.transform).toBe('translate(308.0px, 577.0px)');
        window.dispatchEvent(new Event('resize'));
        expect(element.style.transform).toBe('translate(308.0px, 577.0px)');
        viewport.x = 0;
        window.dispatchEvent(new Event('resize'));
        expect(element.style.transform).toBe('translate(100.0px, 577.0px)');
    });

    it('is left alone once the game stops', () => {
        const { monkey, bubble, say, viewport, abort } = setup();
        monkey.step(0);
        say('Salut');
        abort.abort();

        viewport.y = 600;
        viewport.x = 300;
        window.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('resize'));

        expect(bubble().style.transform).toBe('translate(250.0px, 577.0px)');
    });
});
