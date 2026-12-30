import { expect, it, onTestFinished } from 'vitest';
import { pageSize } from '../../../../assets/game/page/page_size';

const scene = { offsetWidth: 844, offsetHeight: 390 } as HTMLElement;
const ground = { offsetTop: 326 } as HTMLElement;

it('is the scene behind the page, and where its road is', () => {
    expect(pageSize(scene, ground, false)).toEqual({
        width: 844,
        height: 390,
        ground: 326,
        low: undefined,
    });
});

it('says what a notch covers on a low page, where the view is fitted between', () => {
    const { style } = document.documentElement;
    style.setProperty('--safe-left', '47px');
    onTestFinished(() => {
        document.documentElement.removeAttribute('style');
    });

    expect(pageSize(scene, ground, true).low).toEqual({ left: 47, right: 0 });
});
