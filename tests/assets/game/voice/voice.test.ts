import { describe, expect, it } from 'vitest';
import { Clock } from '../../../../assets/game/clock/clock';
import { EventBus } from '../../../../assets/game/events/event_bus';
import type {
    Box,
    GameEvents,
    Point,
} from '../../../../assets/game/events/game_events';
import {
    LINE_TIME,
    lineTime,
    Voice,
} from '../../../../assets/game/voice/voice';
import { pass } from '../clock/pass';
import { bubbleIn } from './bubble';

interface Setup {
    voice: Voice;
    host: HTMLElement;
    events: EventBus<GameEvents>;
    clock: Clock;
    anchor: Point;
    // How far he has sat down, and how big he is drawn.
    seat: { drop: number; size: number };
    viewport: Box;
    bubble: () => HTMLElement;
    say: (text: string, actor?: string) => void;
    wait: (ms: number) => void;
}

const setup = (): Setup => {
    const host = document.createElement('div');
    const events = new EventBus<GameEvents>();
    const clock = new Clock();
    const anchor = { x: 500, y: 665 };
    const seat = { drop: 0, size: 1 };
    const viewport = { x: 0, y: 0, width: 1000, height: 800 };
    const voice = new Voice({
        host,
        events,
        clock,
        actor: 'monkey',
        anchor: (): Point => anchor,
        drop: (): number => seat.drop,
        size: (): number => seat.size,
        viewport: (): Box => viewport,
    });
    bubbleIn(host);
    return {
        voice,
        host,
        events,
        clock,
        anchor,
        seat,
        viewport,
        bubble: () => bubbleIn(host),
        say: (text, actor = 'monkey'): void => {
            events.emit('line.said', { actor, key: 'k', text });
        },
        wait: (ms): void => {
            pass(clock, ms);
        },
    };
};

describe('the bubble', () => {
    it('is in the page from the start, empty and hidden, for a screen reader to listen to', () => {
        const { bubble, host } = setup();

        expect(host.querySelectorAll('.bubble')).toHaveLength(1);
        expect(bubble().tagName).toBe('P');
        expect(bubble().getAttribute('role')).toBe('status');
        expect(bubble().getAttribute('aria-live')).toBe('polite');
        expect(bubble().dataset.state).toBe('hidden');
        expect(bubble().textContent).toBe('');
    });

    it('shows the line the monkey says, as text', () => {
        const { bubble, say } = setup();

        say('Sauve qui peut <b>!</b>');

        expect(bubble().textContent).toBe('Sauve qui peut <b>!</b>');
        expect(bubble().children).toHaveLength(0);
        expect(bubble().dataset.state).toBe('shown');
    });

    it('ignores what the others say', () => {
        const { bubble, say } = setup();

        say('Bzzz', 'drone');

        expect(bubble().textContent).toBe('');
        expect(bubble().dataset.state).toBe('hidden');
    });

    it('goes after 3.2 s, and is emptied so that nothing stays to be read', () => {
        const { bubble, say, wait } = setup();
        say('Salut');

        wait(LINE_TIME - 1);
        expect(bubble().dataset.state).toBe('shown');
        expect(bubble().textContent).toBe('Salut');

        wait(1);
        expect(LINE_TIME).toBe(3200);
        expect(bubble().dataset.state).toBe('hidden');
        expect(bubble().textContent).toBe('');
    });

    it('stays longer for a long line: 60 ms a character', () => {
        const { bubble, say, wait } = setup();
        expect(lineTime('x'.repeat(53))).toBe(LINE_TIME);
        expect(lineTime('x'.repeat(54))).toBe(3240);
        say('x'.repeat(90));

        wait(5399);
        expect(bubble().dataset.state).toBe('shown');
        wait(1);
        expect(bubble().dataset.state).toBe('hidden');
    });

    it('gives way to the next line, which gets its whole time', () => {
        const { bubble, say, wait, clock } = setup();
        say('Premier');
        wait(3000);

        say('Second');
        wait(3000);

        expect(bubble().textContent).toBe('Second');
        expect(bubble().dataset.state).toBe('shown');
        wait(200);
        expect(bubble().dataset.state).toBe('hidden');
        expect(clock.next()).toBeUndefined();
    });
});

describe('placing it', () => {
    it('goes above the monkey’s centre, in the middle of him', () => {
        const { bubble, say } = setup();

        say('Salut');

        expect(bubble().style.transform).toBe('translate(450.0px, 577.0px)');
    });

    it('follows him when told to', () => {
        const { bubble, say, anchor, voice } = setup();
        say('Salut');

        anchor.x = 300.26;
        anchor.y = 400.74;
        voice.place();

        expect(bubble().style.transform).toBe('translate(250.3px, 312.7px)');
    });

    it.each([
        { x: 57, left: '8.0' },
        { x: 58, left: '8.0' },
        { x: 59, left: '9.0' },
        { x: 941, left: '891.0' },
        { x: 942, left: '892.0' },
        { x: 943, left: '892.0' },
    ])(
        'stays 8 px inside the left and right edges of what is seen: at $left for $x',
        ({ x, left }) => {
            const { bubble, say, anchor, voice } = setup();
            say('Salut');

            anchor.x = x;
            voice.place();

            expect(bubble().style.transform).toBe(
                `translate(${left}px, 577.0px)`,
            );
        },
    );

    it.each([
        { y: 79, top: '8.0' },
        { y: 96, top: '8.0' },
        { y: 97, top: '9.0' },
        { y: 849, top: '761.0' },
        { y: 850, top: '762.0' },
        { y: 2000, top: '762.0' },
    ])(
        'stays 8 px inside the top and bottom edges of what is seen: at $top for $y',
        ({ y, top }) => {
            const { bubble, say, anchor, voice } = setup();
            say('Salut');

            anchor.y = y;
            voice.place();

            expect(bubble().style.transform).toBe(
                `translate(450.0px, ${top}px)`,
            );
        },
    );

    it('goes beside him rather than over his face, on the side with room', () => {
        const { bubble, say, anchor, voice } = setup();
        say('Salut');

        anchor.y = 75;
        voice.place();
        expect(bubble().style.transform).toBe('translate(534.0px, 60.0px)');
        anchor.y = 10;
        voice.place();
        expect(bubble().style.transform).toBe('translate(534.0px, 8.0px)');
        anchor.x = 900;
        voice.place();
        expect(bubble().style.transform).toBe('translate(766.0px, 8.0px)');
    });

    it('goes beside him up to the very edges of what is seen', () => {
        const { bubble, say, anchor, viewport, voice } = setup();
        say('Salut');
        anchor.y = 10;
        anchor.x = 858;
        voice.place();
        expect(bubble().style.transform).toBe('translate(892.0px, 8.0px)');

        viewport.width = 270;
        anchor.x = 142;
        voice.place();
        expect(bubble().style.transform).toBe('translate(8.0px, 8.0px)');
    });

    it('goes under him when there is no room beside him either', () => {
        const { bubble, say, anchor, viewport, voice } = setup();
        viewport.width = 220;
        anchor.x = 110;
        anchor.y = 60;
        say('Salut');
        voice.place();
        expect(bubble().style.transform).toBe('translate(60.0px, 116.0px)');
    });

    it('is as far from the edges of him whatever his size', () => {
        const { bubble, say, anchor, seat, viewport, voice } = setup();
        const at = (x: number, y: number): string => {
            anchor.x = x;
            anchor.y = y;
            voice.place();
            return bubble().style.transform;
        };
        seat.size = 1.5;
        say('Salut');
        // 23 px over his head, whose brow is 52.5 px over his middle.
        expect(at(500, 665)).toBe('translate(450.0px, 559.5px)');
        // From 61.5 px, his hair is under it: 12 px from his side.
        expect(at(500, 100)).toBe('translate(450.0px, 8.0px)');
        expect(at(500, 99)).toBe('translate(545.0px, 84.0px)');
        expect(at(900, 99)).toBe('translate(755.0px, 84.0px)');
        // 20 px under his feet.
        viewport.width = 220;
        expect(at(110, 60)).toBe('translate(60.0px, 134.0px)');
    });

    it('comes down with him as he sits, by itself so that the stylesheet can ease it', () => {
        const { bubble, say, anchor, seat, voice } = setup();
        // Silent too, so that it doesn't slide as it shows.
        seat.drop = 11;
        voice.place();
        expect(bubble().style.translate).toBe('0px 11.0px');
        seat.drop = 0;
        say('Salut');
        expect(bubble().style.translate).toBe('0px 0.0px');

        seat.drop = 21.04;
        voice.place();
        expect(bubble().style.transform).toBe('translate(450.0px, 577.0px)');
        expect(bubble().style.translate).toBe('0px 21.0px');

        // No further than what is seen.
        anchor.y = 840;
        voice.place();
        expect(bubble().style.transform).toBe('translate(450.0px, 752.0px)');
        expect(bubble().style.translate).toBe('0px 10.0px');
        anchor.y = 86;
        voice.place();
        expect(bubble().style.transform).toBe('translate(450.0px, 8.0px)');
        expect(bubble().style.translate).toBe('0px 11.0px');
    });

    it('keeps inside the part of the page that is scrolled into view', () => {
        const { bubble, say, anchor, viewport, voice } = setup();
        viewport.x = 100;
        viewport.y = 400;
        say('Salut');

        expect(bubble().style.transform).toBe('translate(450.0px, 577.0px)');
        anchor.x = 0;
        anchor.y = 0;
        voice.place();
        expect(bubble().style.transform).toBe('translate(108.0px, 408.0px)');
        anchor.x = 5000;
        anchor.y = 5000;
        voice.place();
        expect(bubble().style.transform).toBe('translate(992.0px, 1162.0px)');
    });

    it('keeps its left edge in view when it is wider than what is seen', () => {
        const { bubble, say, viewport } = setup();
        viewport.width = 90;
        viewport.height = 20;

        say('Salut');

        expect(bubble().style.transform).toBe('translate(8.0px, 8.0px)');
    });

    it('is left alone while there is nothing to say, and after it is said', () => {
        const { bubble, say, voice, anchor, wait } = setup();

        voice.place();
        expect(bubble().style.transform).toBe('');

        say('Salut');
        wait(LINE_TIME);
        anchor.x = 100;
        voice.place();
        expect(bubble().style.transform).toBe('translate(450.0px, 577.0px)');
    });
});

describe('stopping', () => {
    it('removes the bubble, and stops listening', () => {
        const { voice, host, say, clock } = setup();
        say('Salut');

        voice.stop();
        say('Encore');

        expect(host.querySelector('.bubble')).toBeNull();
        expect(host.children).toHaveLength(0);
        expect(clock.next()).toBeUndefined();
    });

    it('leaves no timer behind', () => {
        const { voice, say, clock } = setup();
        say('Salut');

        voice.stop();

        expect(clock.next()).toBeUndefined();
    });

    it('can be stopped with nothing said', () => {
        const { voice, host } = setup();

        voice.stop();

        expect(host.children).toHaveLength(0);
    });
});

describe('measuring', () => {
    it('reads the bubble’s size when a line is set, and again only when asked', () => {
        const { bubble, say, voice } = setup();
        say('Salut');
        expect(bubble().style.transform).toBe('translate(450.0px, 577.0px)');

        const element = bubble();
        Object.defineProperty(element, 'offsetWidth', { value: 200 });
        Object.defineProperty(element, 'offsetHeight', { value: 50 });
        voice.place();
        expect(element.style.transform).toBe('translate(450.0px, 577.0px)');

        voice.place(true);
        expect(element.style.transform).toBe('translate(400.0px, 557.0px)');
    });
});

describe('the same line twice', () => {
    it('is emptied and set again on the next frame, so that it is announced again', () => {
        const { bubble, say, wait, clock } = setup();
        say('Salut');
        wait(1000);

        say('Salut');
        expect(bubble().textContent).toBe('');
        expect(bubble().dataset.state).toBe('shown');
        wait(1);

        expect(bubble().textContent).toBe('Salut');
        wait(3198);
        expect(bubble().dataset.state).toBe('shown');
        wait(1);
        expect(bubble().dataset.state).toBe('hidden');
        expect(clock.next()).toBeUndefined();
    });

    it('is set at once when the words differ, and a pending refill is dropped for them', () => {
        const { bubble, say, wait } = setup();
        say('Salut');
        say('Salut');

        say('Autre');
        expect(bubble().textContent).toBe('Autre');
        wait(1);

        expect(bubble().textContent).toBe('Autre');
    });

    it('leaves nothing pending when stopped before the refill', () => {
        const { voice, say, clock } = setup();
        say('Salut');
        say('Salut');

        voice.stop();

        expect(clock.next()).toBeUndefined();
    });
});
