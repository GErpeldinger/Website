import { Garden } from '../../../../assets/game/hologram/garden';
import type { Backdrop } from '../../../../assets/game/physics/bodies';
import { HOUSE } from '../../../../assets/game/projection/house';
import type { PageBox } from '../../../../assets/game/projection/meters';
import type { Page } from '../../../../assets/game/projection/view';

// What he can climb by in the hologram on a page of that size, as the game is told of it: with the boxes by the
// road there (left, top, width, height), or without.
export const pictureOn = (
    page: Page,
    meters: readonly (readonly [number, number, number, number])[] = [],
): Pick<Backdrop, 'roofs'> => {
    const { roofs } = new Garden({
        scene: HOUSE,
        page: (): Page => page,
        boxes: (): PageBox[] =>
            meters.map(([x, y, width, height]) => ({ x, y, width, height })),
    }).scenery;
    return { roofs };
};
