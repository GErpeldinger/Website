import { afterEach, describe, expect, it } from 'vitest';
import { safeSides } from '../../../../assets/game/page/safe_area';

describe('safeSides', () => {
    afterEach(() => {
        document.documentElement.removeAttribute('style');
    });

    it('is what the stylesheet has from the browser', () => {
        const { style } = document.documentElement;
        style.setProperty('--safe-left', '47px');
        style.setProperty('--safe-right', '12.5px');

        expect(safeSides()).toEqual({ left: 47, right: 12.5 });
    });

    it('is nothing before the stylesheet is there', () => {
        expect(safeSides()).toEqual({ left: 0, right: 0 });
    });
});
