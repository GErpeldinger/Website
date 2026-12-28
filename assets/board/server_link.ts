import { onlineIn } from './online';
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
    // Shows the totals and the visitors online as they change, until the function it returns is
    // called. The visitors online are null whenever the stream is not open: nobody knows them then.
    follow(
        show: (totals: Counts) => void,
        showOnline: (online: number | null) => void,
    ): () => void;
}

const ask = async (url: string, init?: RequestInit): Promise<unknown> => {
    try {
        const response = await (init ? fetch(url, init) : fetch(url));
        if (response.ok) {
            return await response.json();
        }
    } catch {
        // Gone, or not JSON: the same as a refusal.
    }
    return undefined;
};

// Symfony at `url`, and its Mercure hub at `stream`.
export const serverLink = (url: string, stream: string): BoardLink => ({
    send: async (counts) =>
        totalsIn(
            await ask(url, {
                method: 'POST',
                // The last request of a page that closes still leaves.
                keepalive: true,
                // A report without an answer is lost, and the board must not show it for ever.
                signal: AbortSignal.timeout(PATIENCE),
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(counts),
            }),
        ),
    follow: (show, showOnline) => {
        let source: EventSource;
        // The opening whose answer may say who is online: none once the hub did, which is as recent.
        let asked: symbol | undefined;
        const hearOnline = (received: unknown): void => {
            const online = onlineIn(received);
            if (online !== undefined) {
                asked = undefined;
                showOnline(online);
            }
        };
        const lose = (): void => {
            asked = undefined;
            showOnline(null);
        };
        let retry: ReturnType<typeof setTimeout> | undefined;
        const open = (): void => {
            source = new EventSource(stream);
            // The hub keeps no history: whatever was said while nobody listened (before the page
            // connected, a deploy, a lost network) is in the server's totals.
            source.addEventListener('open', () => {
                const opening = Symbol();
                asked = opening;
                void ask(url).then((received) => {
                    show(totalsIn(received));
                    if (asked === opening) {
                        hearOnline(received);
                    }
                });
            });
            source.addEventListener(
                'message',
                ({ data }: MessageEvent<string>) => {
                    let received: unknown;
                    try {
                        received = JSON.parse(data);
                    } catch {
                        return;
                    }
                    show(totalsIn(received));
                    hearOnline(received);
                },
            );
            // The browser retries after a network error, never after an HTTP one (a 429 of the hub).
            source.addEventListener('error', () => {
                lose();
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
            lose();
        };
    },
});
