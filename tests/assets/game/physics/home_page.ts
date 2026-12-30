import type {
    Backdrop,
    Bounds,
    PieceSpec,
} from '../../../../assets/game/physics/bodies';
import { pageOf } from '../play/pages';

// Three of the measured pages, with the hologram.
const SIZES = {
    desktop: '1280x800',
    phone: '375x812',
    small: '320x568',
} as const;

export type PageName = keyof typeof SIZES;

export const homePage = (
    name: PageName,
): { bounds: Bounds; specs: PieceSpec[]; backdrop: () => Backdrop } => {
    const { bounds, specs, backdrop } = pageOf(SIZES[name]);
    return { bounds, specs, backdrop: (): Backdrop => backdrop };
};
