import type { Point } from '../events/game_events';
import type { Game } from '../game';
import type { Perch } from '../physics/world';
import { after, centre, glide, letGo, sizeOf, slide, take } from './hand';
import { robTwice } from './rob';

// How far under its place the letter is let go, clear of the text on every width, and how long it is
// given to fall.
const DOWN = 330;
const FALL_MS = 1200;
// Those of his that follow are for his art's size. He is let go with his feet over the line below, and lands on it.
const ABOVE = 20;
// Under an edge, his hands reach it. Pulled from there, they slip.
const UNDER = 48;
const PULLED = 160;
// Over an edge, he drops onto it.
const ON_TOP = 55;
// Another edge on the way may have tired his hands: they take this one within a second.
const TIRED_MS = 1100;
// Then he is seen holding on for this long.
const HELD_MS = 1000;
// He hangs by himself when it blows: a fuse is 1.5 s, and he drops after 0.6 s.
const FUSE_LEFT_MS = 1250;

export type ClimbGame = Pick<Game, 'bomb' | 'climb' | 'perches'>;

interface Climb {
    label: string;
    note: string;
    // On a page put back.
    run: (game: ClimbGame) => string | undefined;
}

const picture = (): Element | null => document.querySelector('[data-pose]');
const isHere = (): boolean => picture() !== null;

// The pieces that match, the widest first.
const widest = (selector: string): Element[] =>
    [...document.querySelectorAll(`[data-physics]${selector}`)].sort(
        (a, b) =>
            b.getBoundingClientRect().width - a.getBoundingClientRect().width,
    );

// What the hand does with him and the widest piece of a kind.
const withHim =
    (
        kind: string,
        missing: string,
        act: (
            him: Element,
            piece: Element,
            game: Parameters<Climb['run']>[0],
        ) => void,
    ): Climb['run'] =>
    (game) => {
        const him = picture();
        if (!him) {
            return 'The monkey is not on the page.';
        }
        const [piece] = widest(`[data-physics="${kind}"]`);
        if (!piece) {
            return missing;
        }
        act(him, piece, game);
        return undefined;
    };

// Takes him under an edge, where his hands close on it.
const hangHim = (
    him: Element,
    piece: Element,
    then: (at: Point) => void,
): void => {
    const at = take(him);
    const under = UNDER * sizeOf(him);
    const { x } = centre(piece);
    const { top } = piece.getBoundingClientRect();
    glide(at, { x, y: top + under }, () => {
        after(TIRED_MS, () => {
            then(at);
        });
    });
};

// A point is at a place this near it, as the ways have it.
const NEAR = 40;

const isAt = ({ from, to, y }: Perch, point: Point): boolean =>
    Math.abs(y - point.y) <= NEAR &&
    point.x >= from - NEAR &&
    point.x <= to + NEAR;

// What a place is the top of.
const nameOf = ({ x, y }: Perch): string => {
    const under = [
        ...document.querySelectorAll('[data-physics]:not([data-projected])'),
    ].find((element) => {
        const { left, right, top } = element.getBoundingClientRect();
        return (
            x >= left + window.scrollX &&
            x <= right + window.scrollX &&
            Math.abs(top + window.scrollY - y) <= NEAR
        );
    });
    if (!under) {
        return 'the house';
    }
    return `"${under.textContent.trim() || 'a dot'}"`;
};

const byHeight = (perches: readonly Perch[]): Perch[] =>
    perches.toSorted((a, b) => a.y - b.y);

// Sends him to the first of these points he has a way to, or else as high as he can go, and says so.
const send = (
    { climb, perches }: ClimbGame,
    to: readonly Point[],
    what: string,
): string | undefined => {
    const highest = byHeight(perches);
    climb([...to, ...highest.map(({ x, y }) => ({ x, y }))]);
    if (to.some((point) => perches.some((perch) => isAt(perch, point)))) {
        return undefined;
    }
    return highest[0]
        ? `No way to ${what} on a page this size: he goes as high as he can, to ${nameOf(highest[0])}.`
        : 'There is nothing low enough to climb on this page.';
};

// Up there by the nearest way, or by the one that is said.
const onRoof = (
    { climb, perches }: ClimbGame,
    by?: string,
): string | undefined => {
    const roofs = byHeight(perches).filter(
        ({ far, by: ways }) =>
            far === true && (by === undefined || ways?.includes(by) === true),
    );
    if (isHere() && roofs.length > 0) {
        climb(
            roofs.map(({ x, y }) => ({ x, y })),
            by,
        );
        return undefined;
    }
    return by === undefined
        ? 'There is nobody to climb, or no roof in sight with room for him.'
        : 'There is nobody to climb, or no such way onto a roof on a page this size.';
};

// The ways he holds on to the page, for the Scenarios.
export const climbs: readonly Climb[] = [
    {
        label: 'Climb to the name',
        note: 'Puts the page back and has him climb, hold by hold, to the nearest place on the name where he covers nothing, and sit there.',
        run: (game): string | undefined => {
            const letters = [
                ...document.querySelectorAll('[data-physics="letter"]'),
            ];
            if (!isHere() || letters.length === 0) {
                return 'There is nobody to climb, or no name on the page.';
            }
            // The end of the first line has the most room over it.
            const tops = letters
                .map((letter) => ({
                    x: window.scrollX + centre(letter).x,
                    y: window.scrollY + letter.getBoundingClientRect().top,
                }))
                .sort((a, b) => a.y - b.y || b.x - a.x);
            return send(game, tops, 'the name');
        },
    },
    {
        label: 'Climb onto the roof',
        note: 'Puts the page back and has him go through the garden of the hologram, up by a pipe or by the car, never the same way twice in a row, and sit on the roof.',
        run: (game): string | undefined => onRoof(game),
    },
    {
        label: 'Climb onto the roof by the car',
        note: 'Puts the page back and has him hop onto the bonnet of the car, then onto its roof, leap to the awning over the front door, and step up to the eave.',
        run: (game): string | undefined => onRoof(game, 'car awning'),
    },
    {
        label: 'Take his cigarette from him twice',
        note: 'Puts the page back, takes it right from him and lets go of it over his head, and again once he has it lit: he has had enough, and goes and smokes on a roof, or as high as he can.',
        run: robTwice,
    },
    {
        label: 'Slide him into a hole in the name',
        note: 'Puts the page back, pulls a letter out with the hand, then slides him in its place and lets go: he stands on the line below, and gets down by himself.',
        run: withHim(
            'letter',
            'There is no name on the page.',
            (him, letter) => {
                const { x, y } = centre(letter);
                slide(letter, { x, y: y + DOWN }, () => {
                    after(FALL_MS, () => {
                        slide(him, { x, y: y - ABOVE * sizeOf(him) });
                    });
                });
            },
        ),
    },
    {
        label: 'Drag him slowly past a link',
        note: 'Puts the page back, then the hand drags him under a link: he holds on to it, is pulled away, slips, and is let go.',
        run: withHim('link', 'There is no link on the page.', (him, link) => {
            hangHim(him, link, (at) => {
                after(HELD_MS, () => {
                    glide(at, { x: at.x, y: at.y + PULLED }, () => {
                        letGo(at);
                    });
                });
            });
        }),
    },
    {
        label: 'Bomb while he hangs from the name',
        note: 'Puts the page back, hangs him from a letter with the hand and drops a bomb by his feet: he is let go just before it blows.',
        run: withHim(
            'letter',
            'There is no name on the page.',
            (him, letter, game) => {
                hangHim(him, letter, (at) => {
                    game.bomb({
                        x: window.scrollX + at.x,
                        y: window.scrollY + at.y,
                    });
                    after(FUSE_LEFT_MS, () => {
                        letGo(at);
                    });
                });
            },
        ),
    },
    {
        label: 'He sits on what he stands on',
        note: 'Puts the page back and lays him with the hand on the widest piece: left alone for 5 s, he sits down on its edge.',
        run: (): string | undefined => {
            const him = document.querySelector('[data-pose]');
            const [seat] = widest(':not([data-projected])');
            if (!him || !seat) {
                return 'There is nobody to sit, or nothing to sit on.';
            }
            const { top } = seat.getBoundingClientRect();
            slide(him, { x: centre(seat).x, y: top - ON_TOP * sizeOf(him) });
            return undefined;
        },
    },
];
