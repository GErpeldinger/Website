import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import {
    clearPlacement,
    hasMoved,
    holdOn,
    measureBounds,
    measureViewport,
    measurePieces,
    measureSky,
    isControl,
    pieceAt,
    prefersReducedMotion,
    resetPiece,
    scrollOffset,
    setState,
    writePlacements,
} from '../../../../assets/game/page/page';
import { LOW_PAGE } from '../../../../assets/game/projection/view';
import * as inks from '../../../../assets/game/page/ink';
import type { Point } from '../../../../assets/game/events/game_events';
import { byId, rect, select } from '../dom';

afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
});

// Each element gets the box the test says.
const measured = (html: string, boxes: Record<string, DOMRect>): void => {
    document.body.innerHTML = html;
    for (const [selector, box] of Object.entries(boxes)) {
        vi.spyOn(select(selector), 'getBoundingClientRect').mockReturnValue(
            box,
        );
    }
};

// The sizes of the document, which happy-dom does not lay out.
const rootIs = (
    sizes: Partial<
        Record<'clientWidth' | 'clientHeight' | 'scrollHeight', number>
    >,
): void => {
    for (const [name, size] of Object.entries(sizes)) {
        vi.spyOn(
            document.documentElement,
            name as keyof typeof sizes,
            'get',
        ).mockReturnValue(size);
    }
};

describe('measurePieces', () => {
    it('says where a bare text is drawn, and nothing where the browser can’t tell', () => {
        const ink = { top: -5, bottom: 7 };
        const measure = vi.spyOn(inks, 'inkOf').mockReturnValue(ink);
        document.body.innerHTML = '<i data-physics="letter">a</i>';
        const only = (): object | undefined =>
            measurePieces(document.body, { x: 0, y: 0 }).specs[0];

        expect(only()).toMatchObject({ ink });
        measure.mockReturnValue(undefined);
        expect(only()).not.toHaveProperty('ink');
    });

    it('turns each data-physics element into a spec at its page position', () => {
        measured(
            `<main>
                <p id="a" data-physics="block" data-weight="light">A</p>
                <a id="b" data-physics="link" data-hangable="false" href="/">B</a>
                <span id="c" data-physics="letter">C</span>
            </main>`,
            {
                '#a': rect(10, 20, 200, 60),
                '#b': rect(30, 100, 80, 20),
                '#c': rect(50, 150, 40, 100),
            },
        );

        const { specs } = measurePieces(document.body, { x: 5, y: 1000 });

        expect(specs).toEqual([
            {
                id: 0,
                kind: 'block',
                traits: {
                    grabbable: true,
                    hangable: true,
                    breakable: false,
                    weight: 'light',
                    round: false,
                },
                x: 10 + 100 + 5,
                y: 20 + 30 + 1000,
                width: 200,
                height: 60,
            },
            {
                id: 1,
                kind: 'link',
                traits: {
                    grabbable: true,
                    hangable: false,
                    breakable: false,
                    weight: 'medium',
                    round: false,
                },
                x: 30 + 40 + 5,
                y: 100 + 10 + 1000,
                width: 80,
                height: 20,
            },
            {
                id: 2,
                kind: 'letter',
                traits: {
                    grabbable: true,
                    hangable: true,
                    breakable: false,
                    weight: 'light',
                    round: false,
                },
                x: 50 + 20 + 5,
                y: 150 + 50 + 1000,
                width: 40,
                // A letter's body is trimmed to its glyph.
                height: 74,
            },
        ]);
    });

    it('knows which pieces are of the name', () => {
        measured(
            `<h1 data-name><span id="a" data-physics="block">i</span></h1>
             <p id="b" data-physics="letter">D</p>`,
            { '#a': rect(0, 0, 50, 50), '#b': rect(0, 0, 50, 50) },
        );

        const { specs } = measurePieces(document.body, { x: 0, y: 0 });

        expect(specs.map(({ ofName }) => ofName)).toEqual([true, undefined]);
    });

    it('pins every piece before measuring any, so the states styles are in place', () => {
        measured(
            `<p id="a" data-physics="block">A</p>
             <p id="b" data-physics="photo">B</p>
             <p id="c" data-physics="block">C</p>`,
            {
                '#a': rect(0, 0, 50, 50),
                '#b': rect(0, 0, 50, 50),
                '#c': rect(0, 0, 50, 50),
            },
        );
        const statesWhenMeasured: (string | undefined)[][] = [];
        for (const id of ['a', 'c']) {
            vi.spyOn(byId(id), 'getBoundingClientRect').mockImplementation(
                () => {
                    statesWhenMeasured.push(
                        ['a', 'b', 'c'].map(
                            (other) => byId(other).dataset.state,
                        ),
                    );
                    return rect(0, 0, 50, 50);
                },
            );
        }

        measurePieces(document.body, { x: 0, y: 0 });

        expect(statesWhenMeasured).toEqual([
            ['pinned', undefined, 'pinned'],
            ['pinned', undefined, 'pinned'],
        ]);
    });

    it('reads every override attribute', () => {
        measured(
            `<p id="a" data-physics="letter" data-grabbable="false"
                data-hangable="true" data-breakable="true" data-weight="heavy"
                data-shape="round">A</p>`,
            { '#a': rect(0, 0, 20, 20) },
        );

        const { specs } = measurePieces(document.body, { x: 0, y: 0 });

        expect(specs[0]?.traits).toEqual({
            grabbable: false,
            hangable: true,
            breakable: true,
            weight: 'heavy',
            round: true,
        });
    });

    it('gives a body at least 10 px each way', () => {
        measured('<p id="a" data-physics="block">A</p>', {
            '#a': rect(0, 0, 0, 3),
        });

        const { specs } = measurePieces(document.body, { x: 0, y: 0 });

        expect(specs[0]).toMatchObject({ width: 10, height: 10 });
    });

    it('keeps a body of exactly 10 px as it is', () => {
        measured('<p id="a" data-physics="block">A</p>', {
            '#a': rect(0, 0, 10, 10),
        });

        const { specs } = measurePieces(document.body, { x: 0, y: 0 });

        expect(specs[0]).toMatchObject({ width: 10, height: 10 });
    });

    it('skips an unknown kind and numbers the others without a gap', () => {
        measured(
            `<p id="a" data-physics="photo">A</p>
             <p id="b" data-physics="block">B</p>
             <p id="c">C</p>`,
            {
                '#a': rect(0, 0, 50, 50),
                '#b': rect(0, 0, 50, 50),
                '#c': rect(0, 0, 50, 50),
            },
        );

        const { specs, elements } = measurePieces(document.body, {
            x: 0,
            y: 0,
        });

        expect(specs.map((spec) => spec.id)).toEqual([0]);
        expect(elements.get(0)?.id).toBe('b');
        expect(elements.size).toBe(1);
    });
});

describe('pieceAt', () => {
    it('finds the piece an event target belongs to, the nearest one', () => {
        document.body.innerHTML = `
            <section id="outer" data-physics="block">
                <a id="link" data-physics="link" href="/"><b id="inner">x</b></a>
                <p id="text">text</p>
            </section>
            <p id="plain">plain</p>`;
        const found = measurePieces(document.body, { x: 0, y: 0 });

        expect(pieceAt(found, byId('inner'))).toBe(1);
        expect(pieceAt(found, byId('link'))).toBe(1);
        expect(pieceAt(found, byId('text'))).toBe(0);
        expect(pieceAt(found, byId('plain'))).toBeUndefined();
        expect(pieceAt(found, null)).toBeUndefined();
    });
});

describe('holdOn', () => {
    // A card 40 px wide in the game, from 100, whose face goes from 20 to 140 on the screen.
    const open = (state = 'pinned'): ReturnType<typeof measurePieces> => {
        measured(
            `<a data-physics="link"><i></i></a><b data-physics="letter">a</b>`,
            { a: rect(100, 50, 40, 40), i: rect(20, 50, 120, 40) },
        );
        const pieces = measurePieces(document.body, { x: 7, y: 0 });
        select('a').dataset.state = state;
        return pieces;
    };
    const held = (x: number, pieces = open(), id = 0): Point =>
        holdOn(pieces, id, { x, y: 60 }, { x: 7, y: 0 });

    it('takes an open card by the nearest point of its place', () => {
        expect(held(27)).toEqual({ x: 107, y: 60 });
        expect(held(100)).toEqual({ x: 107, y: 60 });
        expect(held(120)).toEqual({ x: 120, y: 60 });
        expect(held(147, open())).toEqual({ x: 147, y: 60 });
    });

    it('takes it by its other side too', () => {
        const pieces = open();
        vi.spyOn(select('i'), 'getBoundingClientRect').mockReturnValue(
            rect(100, 50, 120, 40),
        );

        expect(held(227, pieces)).toEqual({ x: 147, y: 60 });
    });

    it('leaves alone a press that is not on the face', () => {
        expect(held(26)).toEqual({ x: 26, y: 60 });
        expect(held(148)).toEqual({ x: 148, y: 60 });
    });

    it('leaves alone a loose card, a piece without a face and one that is gone', () => {
        expect(held(50, open('loose'))).toEqual({ x: 50, y: 60 });
        expect(held(50, open(), 1)).toEqual({ x: 50, y: 60 });
        expect(held(50, open(), 9)).toEqual({ x: 50, y: 60 });
    });
});

describe('isControl', () => {
    it.each([
        ['<a href="#"><b id="on">x</b></a>', true],
        ['<button id="on">x</button>', true],
        ['<aside data-out-of-play><p id="on">x</p></aside>', true],
        ['<p id="on">x</p>', false],
    ])('says whether a press is for the page: %s', (html, control) => {
        document.body.innerHTML = html;

        expect(isControl(byId('on'))).toBe(control);
        expect(isControl(null)).toBe(false);
    });
});

describe('measureViewport', () => {
    it('is what the visitor sees: the scroll and the size of the window', () => {
        vi.spyOn(window, 'scrollX', 'get').mockReturnValue(30);
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(250);
        rootIs({ clientWidth: 1000, clientHeight: 700 });

        expect(measureViewport()).toEqual({
            x: 30,
            y: 250,
            width: 1000,
            height: 700,
        });
    });
});

describe('measureSky', () => {
    it('is as wide as the page, clear down to the highest text to be read on it, and seen where it is scrolled', () => {
        document.body.innerHTML = `<main>
            <p data-quiet>low</p><p data-quiet>high</p><p>on a panel</p>
        </main>`;
        document.querySelectorAll('p').forEach((text, i) => {
            const top = [300, 80, 10][i] ?? 0;
            vi.spyOn(text, 'offsetTop', 'get').mockReturnValue(top);
        });
        rootIs({ clientWidth: 1000, clientHeight: 700 });
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(250);

        expect(measureSky(select('main'))).toEqual({
            width: 1000,
            clear: 80,
            top: 250,
            height: 700,
        });
    });
});

describe('measureBounds', () => {
    it('puts the floor at the top of the ground strip, on the page', () => {
        measured('<footer data-ground></footer>', {
            '[data-ground]': rect(0, 400, 1000, 100),
        });
        rootIs({ clientWidth: 1000 });

        expect(measureBounds({ x: 0, y: 250 })).toEqual({
            width: 1000,
            floor: 650,
            inset: 0,
            scale: 1,
            sides: { left: 0, right: 0 },
        });
    });

    it('says how big he is, by the scene behind the page and where its road is', () => {
        document.body.innerHTML = '<div><footer data-ground></footer></div>';
        const query = vi.fn(() => ({ matches: false }) as MediaQueryList);
        vi.spyOn(window, 'matchMedia').mockImplementation(query);
        const sized = (
            selector: string,
            name: keyof HTMLElement,
            size: number,
        ): void => {
            Object.defineProperty(select(selector), name, { value: size });
        };
        sized('div', 'offsetWidth', 1920);
        sized('div', 'offsetHeight', 1080);
        sized('footer', 'offsetTop', 988);

        expect(measureBounds({ x: 0, y: 0 }).scale).toBeCloseTo(1.658, 3);
        expect(query).toHaveBeenCalledExactlyOnceWith(LOW_PAGE);
    });

    it('falls back to the bottom of the document without a ground strip', () => {
        rootIs({ clientWidth: 800, clientHeight: 600, scrollHeight: 2400 });

        expect(measureBounds({ x: 0, y: 0 })).toEqual({
            width: 800,
            floor: 2400,
            inset: 0,
            sides: { left: 0, right: 0 },
        });
    });

    it('never puts the floor above the viewport on a short page', () => {
        rootIs({ clientHeight: 900, scrollHeight: 500 });

        expect(measureBounds({ x: 0, y: 0 }).floor).toBe(900);
    });
});

describe('a page under a notch', () => {
    const notch = (left: string, right: string): void => {
        const { style } = document.documentElement;
        style.setProperty('--safe-left', left);
        style.setProperty('--safe-right', right);
        onTestFinished(() => {
            document.documentElement.removeAttribute('style');
        });
    };

    it('is seen between its sides', () => {
        notch('47px', '30px');
        rootIs({ clientWidth: 1000, clientHeight: 700 });

        expect(measureViewport()).toMatchObject({ x: 47, width: 923 });
    });

    it('is set in by the wider of the two', () => {
        rootIs({ clientWidth: 1000 });

        notch('47px', '30px');
        expect(measureBounds({ x: 0, y: 0 }).inset).toBe(47);
        notch('0px', '30px');
        expect(measureBounds({ x: 0, y: 0 }).inset).toBe(30);
    });

    it('has moved when its size, its floor or either side of it has', () => {
        const bounds = {
            width: 844,
            floor: 390,
            inset: 47,
            scale: 1,
            sides: { left: 47, right: 0 },
        };
        const moved = (to: Partial<typeof bounds>): boolean =>
            hasMoved(bounds, { ...bounds, ...to });

        expect(moved({ sides: { left: 47, right: 0 } })).toBe(false);
        expect(moved({ width: 843 })).toBe(true);
        expect(moved({ floor: 391 })).toBe(true);
        expect(moved({ scale: 1.1 })).toBe(true);
        expect(moved({ sides: { left: 0, right: 47 } })).toBe(true);
        expect(moved({ sides: { left: 47, right: 47 } })).toBe(true);
        expect(moved({ sides: { left: 30, right: 0 } })).toBe(true);
    });
});

describe('scrollOffset', () => {
    it('reads the scroll of the window', () => {
        vi.spyOn(window, 'scrollX', 'get').mockReturnValue(12);
        vi.spyOn(window, 'scrollY', 'get').mockReturnValue(345);

        expect(scrollOffset()).toEqual({ x: 12, y: 345 });
    });
});

describe('writePlacements', () => {
    it('moves each element by its offset and turn', () => {
        document.body.innerHTML = '<p id="a"></p><p id="b"></p>';
        const a = byId('a');
        const b = byId('b');
        const elements = new Map([
            [0, a],
            [1, b],
        ]);

        writePlacements(elements, [
            { id: 1, dx: 12.3456, dy: -7, angle: 0.123456 },
        ]);

        expect(b.style.transform).toBe(
            'translate(12.35px, -7.00px) rotate(0.1235rad)',
        );
        expect(a.style.transform).toBe('');
    });

    it('ignores a placement of an unknown piece', () => {
        expect(() => {
            writePlacements(new Map(), [{ id: 4, dx: 0, dy: 0, angle: 0 }]);
        }).not.toThrow();
    });
});

describe('clearPlacement', () => {
    it('puts an element back where the page has it', () => {
        document.body.innerHTML =
            '<p id="a" style="transform: translate(1px, 1px)"></p>';
        const a = byId('a');

        clearPlacement(a);

        expect(a.style.transform).toBe('');
    });
});

describe('resetPiece', () => {
    it('gives the element back as the server rendered it', () => {
        document.body.innerHTML =
            '<p id="a" data-state="loose" style="transform: translate(1px, 1px)"></p>';
        const a = byId('a');

        resetPiece(a);

        expect(a.style.transform).toBe('');
        expect(a.hasAttribute('data-state')).toBe(false);
    });
});

describe('prefersReducedMotion', () => {
    it.each([true, false])('reads the media query: %s', (matches) => {
        const query = vi.fn().mockReturnValue({ matches });
        vi.spyOn(window, 'matchMedia').mockImplementation(query);

        expect(prefersReducedMotion()).toBe(matches);
        expect(query).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
    });
});

describe('setState', () => {
    it('states the piece on its element for the CSS', () => {
        document.body.innerHTML = '<p id="a"></p>';
        const a = byId('a');

        setState(a, 'held');

        expect(a.dataset.state).toBe('held');
    });
});
