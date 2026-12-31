import '../../../styles/blocks/version.css';
import type { StillCause } from '../../events/game_events';
import { giveBack } from '../context';

const canDraw = (): boolean => {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
        giveBack(gl);
    }
    return gl !== null;
};

// Says on the road which version of the page this is, with why once it is pressed: the still picture, or
// the full version the visitor has `chosen` himself. Returns what puts it away.
export const showNotice = (
    notice: HTMLElement,
    cause: StillCause | 'chosen',
): (() => void) => {
    const details = notice.querySelector('details');
    const all = notice.querySelector<HTMLElement>('[data-show-all]');
    if (!details || !all) {
        return () => undefined;
    }
    const abort = new AbortController();
    const { signal } = abort;
    for (const part of notice.querySelectorAll<HTMLElement>('[data-for]')) {
        part.hidden = part.dataset.for?.split(' ').includes(cause) !== true;
    }
    notice.hidden = false;
    // Where the browser can draw the hologram, however slowly. Asked of it only once someone reads this.
    details.addEventListener(
        'toggle',
        () => {
            all.hidden =
                !['slow', 'asked', 'card'].includes(cause) || !canDraw();
        },
        { once: true, signal },
    );
    details.addEventListener(
        'toggle',
        () => {
            notice.toggleAttribute('data-open', details.open);
        },
        { signal },
    );
    const close = (): void => {
        details.open = false;
    };
    // Before the tools, which Escape puts down. A press on the text leaves the focus to the body.
    addEventListener(
        'keydown',
        (event) => {
            if (event.key !== 'Escape' || !details.open) {
                return;
            }
            event.stopPropagation();
            close();
            const { activeElement, body } = document;
            if (activeElement === body || notice.contains(activeElement)) {
                details.querySelector('summary')?.focus();
            }
        },
        { capture: true, signal },
    );
    addEventListener(
        'pointerdown',
        ({ target }) => {
            if (!notice.contains(target as Node)) {
                close();
            }
        },
        { capture: true, signal },
    );
    return () => {
        abort.abort();
        close();
        notice.removeAttribute('data-open');
        notice.hidden = true;
    };
};
