import { totalsIn, type Counts } from './totals';

// How long a report waits for its answer, in ms.
const PATIENCE = 10_000;

// Before a refused stream is opened again, in ms. The random part spreads the pages refused together.
const RETRY = 45_000;
const RETRY_SPREAD = 30_000;

// The way to the counts every visitor shares. Nothing fails here: a server that is gone, or refuses,
// gives no total, and the board keeps those it has.
export interface BoardLink {
    // Adds these, once: a request that fails is not sent again, as it may have been counted.
    send(counts: Counts): Promise<Counts>;
    // Shows the totals as they change, until the function it returns is called.
    follow(show: (totals: Counts) => void): () => void;
}

const ask = async (url: string, init?: RequestInit): Promise<Counts> => {
    try {
        const response = await (init ? fetch(url, init) : fetch(url));
        return response.ok ? totalsIn(await response.json()) : {};
    } catch {
        return {};
    }
};

// Symfony at `url`, and its Mercure hub at `stream`.
export const serverLink = (url: string, stream: string): BoardLink => ({
    send: (counts) =>
        ask(url, {
            method: 'POST',
            // The last request of a page that closes still leaves.
            keepalive: true,
            // A report without an answer is lost, and the board must not show it for ever.
            signal: AbortSignal.timeout(PATIENCE),
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(counts),
        }),
    follow: (show) => {
        let source: EventSource;
        let retry: ReturnType<typeof setTimeout> | undefined;
        const open = (): void => {
            source = new EventSource(stream);
            // The hub keeps no history: whatever was said while nobody listened (before the page
            // connected, a deploy, a lost network) is in the server's totals.
            source.addEventListener('open', () => {
                void ask(url).then(show);
            });
            source.addEventListener(
                'message',
                ({ data }: MessageEvent<string>) => {
                    let totals: unknown;
                    try {
                        totals = JSON.parse(data);
                    } catch {
                        return;
                    }
                    show(totalsIn(totals));
                },
            );
            // The browser retries after a network error, never after an HTTP one (a 429 of the hub).
            source.addEventListener('error', () => {
                if (source.readyState === EventSource.CLOSED) {
                    retry = setTimeout(
                        open,
                        RETRY + Math.random() * RETRY_SPREAD,
                    );
                }
            });
        };
        open();
        return (): void => {
            clearTimeout(retry);
            source.close();
        };
    },
});
