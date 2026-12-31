import { vi } from 'vitest';
import type { Scene } from '../../../../assets/game/projection/scene';
import { LOW_PAGE } from '../../../../assets/game/projection/view';

// happy-dom lays nothing out, so a test says where an element is: here its values as the page reads them.
export const layout = (
    element: HTMLElement,
    values: Record<string, () => unknown>,
): void => {
    for (const [name, get] of Object.entries(values)) {
        Object.defineProperty(element, name, { get, configurable: true });
    }
};

// What the page watches, and how it is told of a change.
export const sizes = {
    watched: [] as Element[],
    change: (): void => undefined,
    disconnect: vi.fn(),
};
export const stubSizes = (): void => {
    sizes.watched = [];
    vi.stubGlobal(
        'ResizeObserver',
        class {
            constructor(change: () => void) {
                sizes.change = change;
            }
            observe(element: Element): void {
                sizes.watched.push(element);
            }
            disconnect = sizes.disconnect;
        },
    );
};

// The screens the window was on, as the page asks for their density: `move` takes it to another one.
export const screens = {
    asked: [] as string[],
    queries: [] as EventTarget[],
    low: false,
    move: (density: number): void => {
        vi.stubGlobal('devicePixelRatio', density);
        for (const query of [...screens.queries]) {
            query.dispatchEvent(new Event('change'));
        }
    },
};
export const stubScreens = (): void => {
    screens.asked = [];
    screens.queries = [];
    screens.low = false;
    vi.stubGlobal('devicePixelRatio', 1);
    vi.stubGlobal('matchMedia', (query: string) => {
        if (query === LOW_PAGE) {
            return {
                get matches(): boolean {
                    return screens.low;
                },
            };
        }
        const target = new EventTarget();
        screens.asked.push(query);
        screens.queries.push(target);
        return target;
    });
};

// A post, a line on it and the drawing of a box.
export const WIRED: Scene = {
    camera: { eye: [0, 1, -10], yaw: 0, focus: 10 },
    floor: 0,
    road: 5,
    colors: { blue: { light: '#0000ff', strength: 0 } },
    objects: [
        {
            name: 'pole',
            color: 'blue',
            shapes: [
                {
                    kind: 'line',
                    role: 'edge',
                    points: [
                        [0, 0, 0],
                        [0, 1, 0],
                    ],
                },
            ],
        },
    ],
    meters: {
        color: 'blue',
        material: 'enamel',
        z: 2,
        deep: 1,
        lid: { high: 6, over: 3 },
    },
    line: {
        object: 'pole',
        glow: 'blue',
        core: 'blue',
        birds: { body: 'blue', back: 'blue', throat: 'blue' },
        seats: [0],
        perches: [],
        beyond: [],
    },
};
