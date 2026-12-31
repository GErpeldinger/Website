import type { Picture } from '../pen';
import { paintBeam } from './beam';
import { paintGrains } from './grains';
import { lensOf } from './lens';
import { Plate, type Setting } from './plate';
import { paintStrokes } from './strokes';
import { paintSurfaces } from './surfaces';

// Rows developed without a pause.
const AT_ONCE = 32;

// The hologram once it has arrived, painted by the processor: what its shaders draw, from the same numbers, in
// pieces of work short enough for the page to go on between two of them. `pictures` is the scene in parts.
export function* paint(
    pictures: readonly Picture[],
    setting: Setting,
): Generator<void, Plate> {
    const { camera, view, pixels, quiet } = setting;
    const plate = new Plate(setting);
    const lens = lensOf(camera, view, pixels);
    for (let i = 0; i < quiet.length; i += 4) {
        yield;
        plate.hush(quiet.slice(i, i + 4), view.quiet);
    }
    yield;
    yield* paintBeam(plate, setting);
    const hull = Float32Array.from(pictures.flatMap((part) => [...part.hull]));
    yield* paintSurfaces(plate, hull, lens, setting);
    for (const { lines } of pictures) {
        yield* paintStrokes(plate, lines, lens, setting);
    }
    for (const { dots } of pictures) {
        yield* paintGrains(plate, dots, lens, setting);
    }
    for (let row = 0; row < plate.high; row += AT_ONCE) {
        plate.develop(row, Math.min(plate.high, row + AT_ONCE));
        yield;
    }
    return plate;
}
