// What the background shows him, if there is one: where he can go in it. The hologram draws it and
// answers for it; the game only asks, at each frame, as the picture follows the page's size.

// How he holds himself where he rests.
export type RestPose = 'sit';

// A spot of the background as it lands on the page: where his soles are, and how big he is there, from
// 1 on the road.
export interface Spot {
    readonly x: number;
    readonly y: number;
    readonly size: number;
}

export interface Place {
    // How long the way there is from the road, in the pixels of the road.
    readonly length: number;
    // Where he is on the way, from 0 on the road to 1, in front of where he rests.
    at(part: number): Spot;
    readonly rest: Spot;
    readonly pose: RestPose;
}

export interface Scenery {
    readonly names: readonly string[];
    // For someone this high on the road, in pixels.
    place(name: string, height: number): Place | undefined;
}
