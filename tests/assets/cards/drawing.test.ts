import { afterEach, describe, expect, it } from 'vitest';
import { draw } from '../../../assets/cards/drawing';
import { edgesOf, type Edges, type Row } from '../../../assets/cards/edges';
import { selectAll } from '../game/dom';

const row: Row = { names: [70, 60, 100], room: { left: 300, right: 300 } };

afterEach(() => {
    document.body.innerHTML = '';
});

// What each card of the row is drawn with.
const drawn = (edges: Edges): Record<string, string>[] => {
    document.body.innerHTML = '<a></a><a></a><a></a>';
    const cards = selectAll('a');
    draw(cards, edges, row);
    return cards.map(({ style }) =>
        Object.fromEntries(
            ['shift', 'wide', 'icon', 'slide', 'seen', 'askew'].map((name) => [
                name,
                style.getPropertyValue(`--${name}`),
            ]),
        ),
    );
};

const closed = {
    shift: '0.00px',
    wide: '51.00px',
    icon: '51.00px',
    slide: '0.00px',
    seen: '0.000',
    askew: '1.000',
};

describe('the cards as they are drawn', () => {
    it('are at their place when they are closed, askew and without a name', () => {
        expect(drawn(edgesOf(undefined, row))).toEqual([
            closed,
            closed,
            closed,
        ]);
    });

    it('show the name of the open one, straight, its icon and its name in the middle', () => {
        const [left, middle, right] = drawn(edgesOf(0, row));

        expect(left).toEqual({
            shift: '-76.00px',
            wide: '127.00px',
            icon: '51.00px',
            slide: '0.00px',
            seen: '1.000',
            askew: '0.000',
        });
        expect([middle, right]).toEqual([closed, closed]);
    });

    it('move the two others out of the way of the middle one', () => {
        expect(drawn(edgesOf(1, row)).map(({ shift }) => shift)).toEqual([
            '-33.00px',
            '-33.00px',
            '33.00px',
        ]);
    });

    it('show a name once the card is open enough, more and more', () => {
        // The left card opens from 44 px to 120.
        const seen = (open: number): (string | undefined)[] => {
            const [card] = drawn([-22 - 44 - 76 * open, -22, 22, 66]);
            return [card?.seen, card?.askew];
        };

        expect(seen(0.375)).toEqual(['0.000', '0.625']);
        expect(seen(0.6875)).toEqual(['0.500', '0.313']);
        // The spring goes a little past its end.
        expect(seen(1.1)).toEqual(['1.000', '0.000']);
    });

    it('keep the icon and the name in the middle as the card opens', () => {
        const [card] = drawn([-104, -22, 22, 66]);

        // Half open, 89 px wide: what is left on each side of a name of 70 is less than nothing.
        expect(card).toMatchObject({ wide: '89.00px', slide: '-9.50px' });
    });

    it('squeeze the icon of a card that is pushed', () => {
        const [card] = drawn([-52.8, -22, 22, 66]);

        expect(card).toEqual({
            ...closed,
            shift: '13.20px',
            wide: '37.80px',
            icon: '37.80px',
        });
    });
});
