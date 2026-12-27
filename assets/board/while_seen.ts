// How long a hidden page stays connected, in ms: a glance at another tab costs no reconnection.
const PATIENCE = 30_000;

// Keeps something open while the page is in view, and closes it once it has been hidden for a while.
// `open` gives the function that closes. Returns the one that ends it all.
export const whileSeen = (open: () => () => void): (() => void) => {
    const abort = new AbortController();
    let close: (() => void) | undefined;
    let leaving: ReturnType<typeof setTimeout> | undefined;
    const end = (): void => {
        close?.();
        close = undefined;
    };
    const look = (): void => {
        clearTimeout(leaving);
        if (document.hidden) {
            leaving = setTimeout(end, PATIENCE);
        } else {
            close ??= open();
        }
    };
    document.addEventListener('visibilitychange', look, {
        signal: abort.signal,
    });
    look();
    return (): void => {
        abort.abort();
        end();
    };
};
