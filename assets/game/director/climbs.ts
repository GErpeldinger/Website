import type { Point } from '../events/game_events';
import { after, centre, glide, letGo, slide, take } from './hand';

// How far under its place the letter is let go, clear of the text on every width, and how long it is
// given to fall.
const DOWN = 330;
const FALL_MS = 1200;
// He is let go with his feet over the line below: he lands in the hole, instead of going through.
const ABOVE = 20;
// Under an edge, his hands reach it. Pulled from there, they slip.
const UNDER = 48;
const PULLED = 160;
// Over an edge, he drops onto it.
const ON_TOP = 55;
// Half of him, and all of him, standing there.
const HALF_WIDTH = 20;
const HEIGHT = 70;
// Another edge on the way may have tired his hands: they take this one within a second.
const TIRED_MS = 1100;
// Then he is seen holding on for this long.
const HELD_MS = 1000;
// He hangs by himself when it blows: a fuse is 1.5 s, and he drops after 0.6 s.
const FUSE_LEFT_MS = 1250;

interface Climb {
    label: string;
    note: string;
    // On a page put back.
    run: (game: { bomb: (at: Point) => void }) => string | undefined;
}

// The pieces that match, the widest first.
const widest = (selector: string): Element[] =>
    [...document.querySelectorAll(`[data-physics]${selector}`)].sort(
        (a, b) =>
            b.getBoundingClientRect().width - a.getBoundingClientRect().width,
    );

// He fits over the middle of it: no other piece is there.
const hasRoomOnTop = (piece: Element): boolean => {
    const { x } = centre(piece);
    const { top } = piece.getBoundingClientRect();
    return widest('').every((other) => {
        const box = other.getBoundingClientRect();
        return (
            other === piece ||
            box.right < x - HALF_WIDTH ||
            box.left > x + HALF_WIDTH ||
            box.bottom < top - HEIGHT ||
            box.top > top
        );
    });
};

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
        const him = document.querySelector('[data-pose]');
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
    const { x } = centre(piece);
    const { top } = piece.getBoundingClientRect();
    glide(at, { x, y: top + UNDER }, () => {
        after(TIRED_MS, () => {
            then(at);
        });
    });
};

// The ways he holds on to the page, for the Scenarios.
export const climbs: readonly Climb[] = [
    {
        label: 'Slide him into a hole in the name',
        note: 'Puts the page back, pulls a letter out with the hand, then slides him in its place and lets go: he gets out by himself.',
        run: withHim(
            'letter',
            'There is no name on the page.',
            (him, letter) => {
                const { x, y } = centre(letter);
                slide(letter, { x, y: y + DOWN }, () => {
                    after(FALL_MS, () => {
                        slide(him, { x, y: y - ABOVE });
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
        note: 'Puts the page back and lays him with the hand on the widest piece he fits on: left alone for 5 s, he sits down on its edge.',
        run: (): string | undefined => {
            const him = document.querySelector('[data-pose]');
            const seat = widest(':not([data-projected])').find(hasRoomOnTop);
            if (!him || !seat) {
                return 'There is no room for him on any piece.';
            }
            const { top } = seat.getBoundingClientRect();
            slide(him, { x: centre(seat).x, y: top - ON_TOP });
            return undefined;
        },
    },
];
