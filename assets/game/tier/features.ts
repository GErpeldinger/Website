// What the page needs from the browser, by the name of the global that proves it: the CSS layers
// and container queries of the stylesheet, pointer events for the hand, and the loop's own APIs.
// Names of features, never of browsers (docs/architecture.md, Device tiers).
export const REQUIRED_FEATURES = [
    'CSSLayerBlockRule',
    'CSSContainerRule',
    'PointerEvent',
    'ResizeObserver',
    'AbortController',
    'requestAnimationFrame',
    'structuredClone',
] as const;

export type Has = (name: string) => boolean;

export const browserHas: Has = (name) => name in globalThis;

export const featuresPresent = (has: Has): boolean =>
    REQUIRED_FEATURES.every((name) => has(name));
