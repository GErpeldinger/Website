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
        link.follow(show, vi.fn());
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
        link.follow(show, vi.fn());
        FakeEventSource.opened[0]?.say('not JSON');

        expect(show).not.toHaveBeenCalled();
    });

    it('ends when asked', () => {
        const stop = link.follow(vi.fn(), vi.fn());
        expect(FakeEventSource.opened[0]?.closed).toBe(false);

        stop();
        expect(FakeEventSource.opened[0]?.closed).toBe(true);
    });
});

describe('the visitors online', () => {
    const online = vi.fn();
    let stop: () => void;
    const last = (): FakeEventSource | undefined =>
        FakeEventSource.opened.at(-1);
    // The stream opens, and the server is asked: the test says when it answers.
    const open = (): ((body: unknown) => Promise<void>) => {
        let answer: (response: Response) => void = vi.fn();
        request.mockReturnValueOnce(
            new Promise((resolve) => {
                answer = resolve;
            }),
        );
        last()?.open();
        return async (body): Promise<void> => {
            answer(Response.json(body));
            await new Promise((resolve) => setTimeout(resolve, 0));
        };
    };

    beforeEach(() => {
        online.mockReset();
        stop = link.follow(vi.fn(), online);
    });

    it('are those of the server once the stream opens, then those of the hub', async () => {
        const reply = open();
        expect(online).not.toHaveBeenCalled();
        await reply({ ...totals, online: 4 });
        last()?.say('{"online":3}');

        expect(online.mock.calls).toEqual([[4], [3]]);
    });

    it('stay those of the hub when the server’s answer comes after', async () => {
        const reply = open();
        last()?.say('{"online":3}');
        await reply({ ...totals, online: 4 });

        expect(online.mock.calls).toEqual([[3]]);
    });

    it('are still asked for when the hub only gave totals', async () => {
        const reply = open();
        last()?.say('{"bombs":9}');
        await reply({ ...totals, online: 4 });

        expect(online.mock.calls).toEqual([[4]]);
    });

    it('are not known once the stream is lost, whatever answer was on its way', async () => {
        const reply = open();
        last()?.drop();
        expect(online.mock.calls).toEqual([[null]]);
        await reply({ ...totals, online: 4 });
        expect(online).toHaveBeenCalledTimes(1);

        await open()({ ...totals, online: 2 });
        expect(online).toHaveBeenLastCalledWith(2);
    });

    it('are those of the last opening, not of a slower answer to the one before', async () => {
        const slow = open();
        last()?.drop();
        const reply = open();
        await slow({ ...totals, online: 9 });
        expect(online.mock.calls).toEqual([[null]]);

        await reply({ ...totals, online: 2 });
        expect(online).toHaveBeenLastCalledWith(2);
    });

    it('are not known once the page no longer follows', async () => {
        const reply = open();
        stop();
        expect(online.mock.calls).toEqual([[null]]);

        await reply({ ...totals, online: 4 });
        expect(online).toHaveBeenCalledTimes(1);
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
            link.follow(show, vi.fn());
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
        const stop = link.follow(vi.fn(), vi.fn());
        last()?.refuse();
        await vi.runOnlyPendingTimersAsync();
        last()?.refuse();
        await vi.runOnlyPendingTimersAsync();
        expect(FakeEventSource.opened).toHaveLength(3);

        stop();
        expect(last()?.closed).toBe(true);
    });

    it('is left to the browser after a network error', async () => {
        link.follow(vi.fn(), vi.fn());
        last()?.open();
        last()?.drop();

        await vi.runAllTimersAsync();
        expect(FakeEventSource.opened).toHaveLength(1);
    });

    it('is not opened again once no longer followed', async () => {
        const stop = link.follow(vi.fn(), vi.fn());
        last()?.refuse();
        stop();

        await vi.runAllTimersAsync();
        expect(FakeEventSource.opened).toHaveLength(1);
    });
});
