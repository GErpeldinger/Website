import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serverLink } from '../../../assets/board/server_link';
import { FakeEventSource } from './fake_event_source';

const totals = { bombs: 3, tornadoes: 0, throws: 1, repairs: 0 };
const request = vi.fn<typeof fetch>();
const link = serverLink('/counts', '/hub');

beforeEach(() => {
    request.mockReset();
    request.mockResolvedValue(Response.json(totals));
    FakeEventSource.opened = [];
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('sending', () => {
    it('posts the counts, even from a page that is closing, and gives the totals back', async () => {
        const late = AbortSignal.abort();
        const limit = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(late);
        expect(await link.send({ bombs: 2 })).toEqual(totals);
        expect(request.mock.calls).toEqual([
            [
                '/counts',
                {
                    method: 'POST',
                    keepalive: true,
                    signal: late,
                    headers: { 'Content-Type': 'application/json' },
                    body: '{"bombs":2}',
                },
            ],
        ]);
        // An action whose answer never comes is not shown for ever.
        expect(limit).toHaveBeenCalledWith(10_000);
    });

    it('has no totals to give when the server refuses', async () => {
        request.mockResolvedValue(Response.json(totals, { status: 429 }));

        expect(await link.send({ bombs: 2 })).toEqual({});
    });

    it('has no totals to give when the network fails, or the answer is not JSON', async () => {
        request.mockRejectedValueOnce(new TypeError('Failed to fetch'));
        expect(await link.send({ bombs: 2 })).toEqual({});

        request.mockResolvedValueOnce(new Response('<html>'));
        expect(await link.send({ bombs: 2 })).toEqual({});
    });
});

describe('following', () => {
    it('gives the totals the hub sends, and those of the server each time the stream opens', async () => {
        const show = vi.fn();
        link.follow(show);
        const [stream] = FakeEventSource.opened;
        expect(stream?.url).toBe('/hub');
        expect(request).not.toHaveBeenCalled();

        stream?.open();
        await vi.waitFor(() => {
            expect(show.mock.calls).toEqual([[totals]]);
        });
        expect(request.mock.calls).toEqual([['/counts']]);

        stream?.say('{"bombs":9}');
        expect(show).toHaveBeenLastCalledWith({ bombs: 9 });

        stream?.open();
        expect(request).toHaveBeenCalledTimes(2);
    });

    it('ignores a message it cannot read', () => {
        const show = vi.fn();
        link.follow(show);
        FakeEventSource.opened[0]?.say('not JSON');

        expect(show).not.toHaveBeenCalled();
    });

    it('ends when asked', () => {
        const stop = link.follow(vi.fn());
        expect(FakeEventSource.opened[0]?.closed).toBe(false);

        stop();
        expect(FakeEventSource.opened[0]?.closed).toBe(true);
    });
});

describe('a refused stream', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    const last = (): FakeEventSource | undefined =>
        FakeEventSource.opened.at(-1);

    it.each([
        [0, 45_000],
        [0.5, 60_000],
    ])(
        'is opened again after a while, not all at once: draw %s',
        async (draw, wait) => {
            vi.spyOn(Math, 'random').mockReturnValue(draw);
            const show = vi.fn();
            link.follow(show);
            last()?.refuse();

            await vi.advanceTimersByTimeAsync(wait - 1);
            expect(FakeEventSource.opened).toHaveLength(1);

            await vi.advanceTimersByTimeAsync(1);
            expect(FakeEventSource.opened).toHaveLength(2);
            expect(last()?.url).toBe('/hub');

            last()?.open();
            await vi.waitFor(() => {
                expect(show.mock.calls).toEqual([[totals]]);
            });
        },
    );

    it('is tried again each time it is refused', async () => {
        const stop = link.follow(vi.fn());
        last()?.refuse();
        await vi.runOnlyPendingTimersAsync();
        last()?.refuse();
        await vi.runOnlyPendingTimersAsync();
        expect(FakeEventSource.opened).toHaveLength(3);

        stop();
        expect(last()?.closed).toBe(true);
    });

    it('is left to the browser after a network error', async () => {
        link.follow(vi.fn());
        last()?.open();
        last()?.drop();

        await vi.runAllTimersAsync();
        expect(FakeEventSource.opened).toHaveLength(1);
    });

    it('is not opened again once no longer followed', async () => {
        const stop = link.follow(vi.fn());
        last()?.refuse();
        stop();

        await vi.runAllTimersAsync();
        expect(FakeEventSource.opened).toHaveLength(1);
    });
});
