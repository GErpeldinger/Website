import { atOnce } from '../projection/at_once';
import type { Scenery } from '../ports/scenery';
import { metersIn, type PageBox } from '../projection/meters';
import type { Seen } from '../projection/outline';
import { placeIn, placesOf } from '../projection/places';
import {
    hiddenAt,
    roadBoxesIn,
    thingsBy,
    type RoadBox,
} from '../projection/road_boxes';
import { roofsIn } from '../projection/roofs';
import type { Scene } from '../projection/scene';
import type { Thing } from '../projection/sight';
import { inHisOwn, scaleOn } from '../projection/stature';
import { viewOf, type Page, type View } from '../projection/view';

export interface GardenOptions {
    scene: Scene;
    page: () => Page;
    // Where the page has the boxes by the road.
    boxes: () => PageBox[];
}

// Who walks and climbs in the picture is this big on the road, in his own px, and goes this far.
const CLIMBER = {
    wide: 40,
    high: 70,
    hop: 140,
    leap: { up: 140, across: 140, reach: 79 },
};

// The picture on a page of one size, in his own px, and what was worked out from it.
interface Sight {
    key: string;
    view: View;
    boxes: RoadBox[];
    things: Thing[];
    // By name, then by how high who goes there is.
    places: Map<string, ReturnType<Scenery['place']>>;
    names?: readonly string[];
    roofs?: Scenery['roofs'];
}

// What the picture is to someone who walks in it. The page is read again when he asks for a place or a way, and its
// boxes only when it has another size, or when it says that they moved.
export class Garden {
    readonly #options: GardenOptions;
    #sight: Sight | undefined;

    constructor(options: GardenOptions) {
        this.#options = options;
    }

    // The page may have moved its boxes.
    moved(): void {
        this.#sight = undefined;
    }

    // Works out what the game asks for at once when it gets the scenery, with pauses.
    *prepare(): Generator<void> {
        const sight = this.#look();
        sight.names = this.#names;
        yield;
        sight.roofs ??= yield* this.#findRoofs(sight);
    }

    get scenery(): Scenery {
        const { page } = this.#options;
        const names = (): readonly string[] => this.#names;
        const roofs = (): Scenery['roofs'] => this.#roofs;
        return {
            get names(): readonly string[] {
                return names();
            },
            get scale(): number {
                return scaleOn(page());
            },
            get roofs(): Scenery['roofs'] {
                return roofs();
            },
            place: (name, high) => this.#place(this.#look(), name, high),
            hiddenAt: (z): Seen[][] => {
                const { boxes, view } = this.#latest;
                return hiddenAt(boxes, z, view);
            },
        };
    }

    // The picture as the page is now.
    #look(): Sight {
        const { scene, page: read, boxes: measure } = this.#options;
        const page = read();
        const onPage = viewOf(page, scene);
        const view = inHisOwn(onPage, scaleOn(page));
        const key = JSON.stringify(view);
        if (this.#sight?.key !== key) {
            const meters = metersIn(scene, onPage, measure());
            const boxes = roadBoxesIn(meters, scene, view);
            const things = thingsBy(boxes, view);
            this.#sight = { key, view, boxes, things, places: new Map() };
        }
        return this.#sight;
    }

    get #latest(): Sight {
        return this.#sight ?? this.#look();
    }

    #place(
        { view, things, places }: Sight,
        name: string,
        high: number,
    ): ReturnType<Scenery['place']> {
        const { scene } = this.#options;
        const key = `${name} ${String(high)}`;
        if (!places.has(key)) {
            const climber = { ...CLIMBER, high };
            places.set(key, placeIn(scene, view, name, climber, things));
        }
        return places.get(key);
    }

    // Those he can go to.
    get #names(): readonly string[] {
        const sight = this.#latest;
        sight.names ??= placesOf(this.#options.scene).filter((name) =>
            this.#place(sight, name, CLIMBER.high),
        );
        return sight.names;
    }

    get #roofs(): Scenery['roofs'] {
        const sight = this.#look();
        sight.roofs ??= atOnce(this.#findRoofs(sight));
        return sight.roofs;
    }

    *#findRoofs({ view, things }: Sight): Generator<void, Scenery['roofs']> {
        const { center, horizon, focal } = view;
        const { scene } = this.#options;
        return {
            eye: { center, horizon, focal },
            all: yield* roofsIn(scene, view, CLIMBER, things),
        };
    }
}
