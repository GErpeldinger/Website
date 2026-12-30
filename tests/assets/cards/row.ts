import { vi } from 'vitest';
import { rect, select, selectAll } from '../game/dom';

// The row of cards as the page has it, 132 px wide from 334, so its middle is at 400 on a page 1000 px wide.
// Each name is 70 px wide.
export const layRow = (attributes = ''): HTMLElement[] => {
    document.body.innerHTML = `<nav ${attributes}>${[0, 1, 2]
        .map(
            (card) =>
                `<a href="#${String(card)}" data-cards-target="card"><span class="card-face"><i></i><span class="card-name">name</span></span></a>`,
        )
        .join('')}</nav><p>beside</p>`;
    vi.spyOn(select('nav'), 'getBoundingClientRect').mockReturnValue(
        rect(334, 200, 132, 44),
    );
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(
        1000,
    );
    for (const name of selectAll('.card-name')) {
        vi.spyOn(name, 'offsetWidth', 'get').mockReturnValue(70);
    }
    return selectAll('nav > a');
};

// The cards whose names show whole.
export const shown = (): number[] =>
    selectAll('nav > a').flatMap(({ style }, card) =>
        style.getPropertyValue('--seen') === '1.000' ? [card] : [],
    );

export const wide = (card: number): number =>
    parseFloat(
        selectAll('nav > a')[card]?.style.getPropertyValue('--wide') ?? '',
    );
