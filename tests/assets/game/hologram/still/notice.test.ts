import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StillCause } from '../../../../../assets/game/events/game_events';
import { showNotice } from '../../../../../assets/game/hologram/still/notice';
import { pointer, select } from '../../dom';

// As partials/version.html.twig, with the keys of its words.
const whys = [
    ['slow', 'slow'],
    ['slow', 'slow_check'],
    ['asked', 'asked'],
    ['card', 'card'],
    ['webgl', 'webgl'],
    ['failed', 'failed'],
    ['chosen', 'chosen'],
];
const markup = `<aside data-version hidden><details>
    <summary>
        <span data-for="slow asked card webgl failed">light</span>
        <span data-for="chosen">full</span>
    </summary>
    ${whys.map(([cause = '', key = '']) => `<p data-for="${cause}">${key}</p>`).join('')}
    <p data-show-all hidden><a href="?version=full">show</a></p>
    <p data-for="chosen"><a href="?version=light">back</a></p>
</details></aside>`;

const notice = (): HTMLElement => select('[data-version]');
const details = (): HTMLDetailsElement =>
    select('details') as HTMLDetailsElement;
const shown = (selector: string): string[] =>
    [...notice().querySelectorAll<HTMLElement>(selector)]
        .filter((part) => !part.closest('[hidden]'))
        .map((part) => part.textContent.trim());

let left: AbortController;
let hide: () => void;
const show = (cause: StillCause | 'chosen'): void => {
    hide = showNotice(notice(), cause);
};
const open = (): void => {
    details().open = true;
    details().dispatchEvent(new Event('toggle'));
};
const press = (key: string): KeyboardEvent => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true });
    select('summary').dispatchEvent(event);
    return event;
};

const loseContext = vi.fn();
const getContext = vi.fn<(kind: string) => object | null>();

beforeEach(() => {
    left = new AbortController();
    document.body.innerHTML = `${markup}<p id="elsewhere"></p>`;
    getContext.mockReturnValue({ getExtension: () => ({ loseContext }) });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
        getContext as never,
    );
});

afterEach(() => {
    hide();
    left.abort();
    vi.restoreAllMocks();
    vi.clearAllMocks();
    document.body.innerHTML = '';
});

describe('the mention of the version', () => {
    it('is hidden until the page knows', () => {
        expect(notice().hidden).toBe(true);
        show('slow');
        expect(notice().hidden).toBe(false);
        expect(details().open).toBe(false);
    });

    it.each<[StillCause | 'chosen', string, string[]]>([
        ['slow', 'light', ['slow', 'slow_check']],
        ['asked', 'light', ['asked']],
        ['card', 'light', ['card']],
        ['webgl', 'light', ['webgl']],
        ['failed', 'light', ['failed']],
        ['chosen', 'full', ['chosen']],
    ])('says why (%s)', (cause, name, why) => {
        show(cause);
        expect(shown('summary > span')).toEqual([name]);
        expect(shown('p:not(:has(a))')).toEqual(why);
    });

    it.each<[StillCause | 'chosen', string[]]>([
        ['slow', ['show']],
        ['asked', ['show']],
        ['card', ['show']],
        ['webgl', []],
        ['failed', []],
        ['chosen', ['back']],
    ])('offers the other version where there is one (%s)', (cause, links) => {
        show(cause);
        open();
        expect(shown('a')).toEqual(links);
    });

    it('asks the browser for the hologram once it is read, and once only', () => {
        show('slow');
        expect(getContext).not.toHaveBeenCalled();
        expect(shown('a')).toEqual([]);
        open();
        expect(getContext).toHaveBeenCalledExactlyOnceWith('webgl2');
        expect(loseContext).toHaveBeenCalledTimes(1);
        open();
        expect(getContext).toHaveBeenCalledTimes(1);
    });

    it('doesn’t offer what the browser can’t draw', () => {
        getContext.mockReturnValue(null);
        show('slow');
        open();
        expect(shown('a')).toEqual([]);
    });

    it('lies over everything once open only', () => {
        show('slow');
        open();
        expect(notice().dataset.open).toBe('');
        details().open = false;
        details().dispatchEvent(new Event('toggle'));
        expect(notice().dataset.open).toBeUndefined();
    });

    it('closes by Escape, which goes no further, and gives the focus back', () => {
        const heard = vi.fn();
        window.addEventListener('keydown', heard, { signal: left.signal });
        show('slow');
        open();
        press('a');
        expect(details().open).toBe(true);
        expect(heard).toHaveBeenCalledTimes(1);
        press('Escape');
        expect(details().open).toBe(false);
        expect(document.activeElement).toBe(select('summary'));
        expect(heard).toHaveBeenCalledTimes(1);
        // Closed, the key is the tools'.
        press('Escape');
        expect(heard).toHaveBeenCalledTimes(2);
    });

    it('closes by Escape wherever the focus is, and takes it from nothing else', () => {
        const other = select('#elsewhere');
        other.tabIndex = 0;
        const heard = vi.fn();
        window.addEventListener('keydown', heard, { signal: left.signal });
        const escape = (on: HTMLElement): void => {
            on.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
            );
        };
        show('slow');
        // A press on its text leaves the focus to the body.
        open();
        escape(document.body);
        expect(details().open).toBe(false);
        expect(document.activeElement).toBe(select('summary'));

        open();
        other.focus();
        escape(other);
        expect(details().open).toBe(false);
        expect(document.activeElement).toBe(other);

        open();
        select('a').focus();
        escape(select('a'));
        expect(document.activeElement).toBe(select('summary'));
        expect(heard).not.toHaveBeenCalled();
    });

    it('closes by a press elsewhere, even one that something stops', () => {
        const elsewhere = select('#elsewhere');
        elsewhere.addEventListener('pointerdown', (event) => {
            event.stopPropagation();
        });
        show('slow');
        open();
        pointer(select('p', notice()), 'pointerdown');
        expect(details().open).toBe(true);
        pointer(elsewhere, 'pointerdown');
        expect(details().open).toBe(false);
    });

    it('goes with the game', () => {
        show('slow');
        open();
        hide();
        expect(notice().hidden).toBe(true);
        expect(details().open).toBe(false);
        expect(notice().dataset.open).toBeUndefined();
        open();
        expect(notice().dataset.open).toBeUndefined();
        expect(getContext).toHaveBeenCalledTimes(1);
        press('Escape');
        pointer(document.body, 'pointerdown');
        expect(details().open).toBe(true);
    });

    it('stays away from a page that lacks its parts', () => {
        select('details').remove();
        show('slow');
        expect(notice().hidden).toBe(true);
        expect(hide).not.toThrow();
    });
});
