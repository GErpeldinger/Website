import type { Backdrop } from '../../../../assets/game/physics/bodies';
import { HOUSE } from '../../../../assets/game/projection/house';
import { roofsIn } from '../../../../assets/game/projection/roofs';
import { inHisOwn, scaleOn } from '../../../../assets/game/projection/stature';
import { viewOf } from '../../../../assets/game/projection/view';

// What he can climb by in the hologram on a page of that size, as the game is told of it.
export const pictureOn = (
    page: Parameters<typeof viewOf>[0],
): Pick<Backdrop, 'roofs'> => {
    const view = inHisOwn(viewOf(page, HOUSE), scaleOn(page));
    const { center, horizon, focal } = view;
    return {
        roofs: {
            eye: { center, horizon, focal },
            all: roofsIn(HOUSE, view, {
                wide: 40,
                high: 70,
                hop: 140,
                leap: { up: 140, across: 140, reach: 79 },
            }),
        },
    };
};
