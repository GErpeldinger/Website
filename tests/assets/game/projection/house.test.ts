import { describe, expect, it } from 'vitest';
import { HOUSE } from '../../../../assets/game/projection/house';
import { project } from '../../../../assets/game/projection/project';
import { viewOf } from '../../../../assets/game/projection/view';
import { hullOf, landing, linesOf, printOf } from './picture';

describe('the house', () => {
    it.each([
        ['a desktop', 1440, 900, 92],
        ['a phone', 375, 812, 84],
        ['the narrowest phone', 320, 772, 84],
    ])(
        'stands whole in the frame of %s, off the road',
        (_name, width, height, strip) => {
            const view = viewOf(
                { width, height, ground: height - strip },
                HOUSE,
            );
            // Without the wood behind it, and the floor.
            const objects = HOUSE.objects.filter(
                ({ name }) => !['wood', 'tall trees', 'ground'].includes(name),
            );
            const picture = project({ ...HOUSE, objects }, view);
            const places = [
                ...linesOf(picture).flatMap(({ from, to }) => [from, to]),
                ...hullOf(picture).map(({ at }) => at),
            ].map((point) => landing(point, HOUSE.camera, view));
            const xs = places.map(([x]) => x);
            const ys = places.map(([, y]) => y);
            expect(Math.min(...xs)).toBeGreaterThan(0);
            expect(Math.max(...xs)).toBeLessThan(width);
            expect(Math.max(...ys)).toBeLessThanOrEqual(view.ground);
        },
    );

    it('keeps the picture settled', () => {
        const pictures = [
            { density: 1, narrow: false },
            { density: 0.4, narrow: true },
        ].map((view) => project(HOUSE, view));
        expect(pictures.map(printOf)).toMatchSnapshot();
    });
});
