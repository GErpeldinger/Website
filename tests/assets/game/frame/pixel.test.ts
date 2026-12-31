import { afterEach, expect, it } from 'vitest';
import { faintPixel } from '../../../../assets/game/frame/pixel';

afterEach(() => {
    document.body.innerHTML = '';
});

it('is one pixel that nobody meets, at the end of the page', () => {
    document.body.innerHTML = '<main></main>';
    faintPixel();
    const pixel = document.body.lastElementChild as HTMLElement;

    expect(document.body.children).toHaveLength(2);
    expect(pixel.ariaHidden).toBe('true');
    expect(pixel.style.position).toBe('fixed');
    expect(pixel.style.top).toBe('0px');
    expect(pixel.style.left).toBe('0px');
    expect(pixel.style.width).toBe('1px');
    expect(pixel.style.height).toBe('1px');
    expect(pixel.style.pointerEvents).toBe('none');
});

it('takes another colour at each change, too faint to be seen', () => {
    const pixel = faintPixel();
    const { style } = document.body.lastElementChild as HTMLElement;
    const colors = [1, 2, 3].map(() => {
        pixel.change();
        return style.background;
    });

    expect(colors).toEqual(['#00000003', '#00000006', '#00000003']);
});

it('leaves the page as it was', () => {
    faintPixel().remove();

    expect(document.body.children).toHaveLength(0);
});
