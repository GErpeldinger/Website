import { Application } from '@hotwired/stimulus';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import BoardController from '../../../assets/controllers/board_controller';
import { EventBus } from '../../../assets/game/events/event_bus';
import type { GameEvents } from '../../../assets/game/events/game_events';
import { FakeEventSource } from '../board/fake_event_source';
import { select } from '../game/dom';

const request = vi.fn<typeof fetch>();
const moved = vi.fn<(detail: unknown) => void>();
const counted = vi.fn<(detail: unknown) => void>();
let left: AbortController;
let application: Application;
let events: EventBus<GameEvents>;

const markup = `
    <section data-controller="board" data-board-url-value="/counts" data-board-stream-value="/hub"
        data-board-alone-value="Only you" data-board-several-value="%count% visitors"
        data-action="game:started@window->board#start game:stopped@window->board#stop visibilitychange@document->board#send pointermove@window->board#point">
        <b data-board-target="total" data-action-name="bombs" data-total="1200">1,200</b>
        <b data-board-target="total" data-action-name="throws"><i>—</i></b>
        <b data-board-target="online"><i>—</i></b>
        <span data-board-target="total" data-action-name="bombs" data-total="1200">1,200</span>
        <button data-action="board#read">Read</button>
        <i data-board-target="birds"><u data-board-target="words"></u></i>
        <p data-physics="letter"><s>G</s></p><a>Link</a>
    </section>`;

const bombs = (): HTMLElement => select('[data-action-name="bombs"]');
const throws = (): HTMLElement => select('[data-action-name="throws"]');
const online = (): HTMLElement => select('[data-board-target="online"]');
const hub = (): FakeEventSource | undefined => FakeEventSource.opened.at(-1);
const start = (): void => {
    window.dispatchEvent(
        new CustomEvent('game:started', { detail: { game: { events } } }),
    );
};
const blow = (): void => {
    const at = { x: 0, y: 0 };
    events.emit('bomb.exploded', { id: 1, at, radius: 260, freed: [] });
};
const stop = (): void => {
    window.dispatchEvent(new CustomEvent('game:stopped'));
};
const throwPiece = (): void => {
    events.emit('item.thrown', { id: 1, kind: 'letter', speed: 12 });
};

beforeEach(async () => {
    vi.useFakeTimers();
    request.mockReset();
    request.mockResolvedValue(Response.json({ throws: 5 }));
    moved.mockReset();
    counted.mockReset();
    left = new AbortController();
    window.addEventListener(
        'board:online',
        (event) => {
            counted((event as CustomEvent).detail);
        },
        { signal: left.signal },
    );
    window.addEventListener(
        'board:moved',
        (event) => {
            moved((event as CustomEvent).detail);
        },
        { signal: left.signal },
    );
    FakeEventSource.opened = [];
    vi.stubGlobal('fetch', request);
    vi.stubGlobal('EventSource', FakeEventSource);
    events = new EventBus<GameEvents>();
    document.documentElement.lang = 'en';
    document.body.innerHTML = markup;
    application = Application.start();
    application.register('board', BoardController);
    await Promise.resolve();
});

afterEach(async () => {
    // The board leaves the hub and the document, or it would answer the next test too.
    document.body.innerHTML = '';
    await Promise.resolve();
    application.stop();
    left.abort();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
});

it('shows the totals the hub sends, grouped as the page’s language does', () => {
    expect(hub()?.url).toBe('/hub');
    hub()?.say('{"bombs":1234567}');

    expect(bombs().textContent).toBe('1,234,567');
    expect(bombs().dataset.total).toBe('1234567');
    expect(throws().textContent).toBe('—');
});

it('writes them in French on the French page', () => {
    document.documentElement.lang = 'fr';
    hub()?.say('{"bombs":1201}');

    expect(bombs().textContent).toBe('1\u202F201');
});

it('gives a value to a counter that had none, zero included', () => {
    hub()?.say('{"throws":0}');

    expect(throws().textContent).toBe('0');
    expect(throws().children).toHaveLength(0);
    expect(moved.mock.calls).toEqual([[{ actions: ['throws'], own: false }]]);
});

it('never goes back: two totals may arrive in the wrong order', () => {
    hub()?.say('{"bombs":1300}');
    hub()?.say('{"bombs":1299}');

    expect(bombs().textContent).toBe('1,300');
});

it('tells of the totals that moved, once for all of them, and not of the others', () => {
    const text = bombs().firstChild;
    hub()?.say('{"bombs":1200}');
    expect(moved).not.toHaveBeenCalled();
    expect(bombs().firstChild).toBe(text);

    hub()?.say('{"bombs":1201,"throws":3}');
    expect(moved.mock.calls).toEqual([
        [{ actions: ['bombs', 'throws'], own: false }],
    ]);
});

it('writes a total wherever the page has it', () => {
    hub()?.say('{"bombs":1201}');
    expect(select('span').textContent).toBe('1,201');
    expect(select('span').dataset.total).toBe('1201');
});

it('tells of every total when its button is pressed', () => {
    select('button').click();
    expect(moved.mock.calls).toEqual([
        [
            {
                actions: ['bombs', 'tornadoes', 'throws', 'repairs'],
                own: true,
            },
        ],
    ]);
});

it('shows how many are online, up and down, and tells of no total', () => {
    hub()?.say('{"online":1200}');
    expect(online().textContent).toBe('1,200');

    hub()?.say('{"online":3}');
    expect(online().textContent).toBe('3');
    expect(bombs().textContent).toBe('1,200');
    expect(moved).not.toHaveBeenCalled();
});

it('says how many they are over the birds, and to the hologram', () => {
    const words = (): string => select('u').textContent;
    expect(words()).toBe('');
    hub()?.say('{"online":1}');
    expect(words()).toBe('Only you');
    hub()?.say('{"online":2}');
    expect(words()).toBe('2 visitors');
    hub()?.say('{"online":1200}');
    expect(words()).toBe('1,200 visitors');
    hub()?.drop();
    // The birds stay a while: so do their words.
    expect(words()).toBe('1,200 visitors');
    expect(counted.mock.calls).toEqual([
        [{ online: 1 }],
        [{ online: 2 }],
        [{ online: 1200 }],
        [{ online: null }],
    ]);
});

it('shows it while the birds are pointed at, but not through a piece or a link', () => {
    const birds = select('[data-board-target="birds"]');
    vi.spyOn(birds, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(100, 200, 50, 30),
    );
    const point = (x: number, y: number, on: EventTarget = window): boolean => {
        on.dispatchEvent(
            new MouseEvent('pointermove', {
                clientX: x,
                clientY: y,
                bubbles: true,
            }),
        );
        return birds.hasAttribute('data-pointed');
    };
    expect(point(125, 215)).toBe(true);
    expect(point(101, 201)).toBe(true);
    expect(point(149, 229)).toBe(true);
    for (const [x, y] of [
        [100, 215],
        [150, 215],
        [125, 200],
        [125, 230],
    ] as const) {
        expect(point(x, y)).toBe(false);
    }
    expect(point(125, 215, document.body)).toBe(true);
    for (const closer of ['s', 'a', 'button']) {
        expect(point(125, 215, select(closer))).toBe(false);
    }
});

it('shows the dash again while the stream is lost', () => {
    hub()?.say('{"online":3}');
    hub()?.drop();
    expect(online().innerHTML).toBe('<i>—</i>');

    hub()?.say('{"online":2}');
    expect(online().innerHTML).toBe('2');
});

it('gives the dash back to a board that leaves the page, for its return', async () => {
    const board = select('section');
    hub()?.say('{"online":3}');
    board.remove();
    await Promise.resolve();
    expect(board.querySelector('[data-board-target="online"]')?.innerHTML).toBe(
        '<i>—</i>',
    );

    document.body.append(board);
    await Promise.resolve();
    hub()?.say('{"online":3}');
    hub()?.drop();
    expect(online().innerHTML).toBe('<i>—</i>');
});

it('sends what the visitor did in the game, and shows the totals of the answer', async () => {
    start();
    throwPiece();
    throwPiece();
    await vi.advanceTimersByTimeAsync(3000);

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0]?.[0]).toBe('/counts');
    expect(request.mock.calls[0]?.[1]?.body).toBe('{"throws":2}');
    expect(throws().textContent).toBe('5');
});

it('moves the visitor’s number at once, as his own, and tells of it once: not again when the server confirms', async () => {
    request.mockResolvedValue(Response.json({ bombs: 1201 }));
    start();
    blow();
    expect(bombs().textContent).toBe('1,201');
    expect(bombs().dataset.total).toBe('1201');
    expect(request).not.toHaveBeenCalled();

    vi.advanceTimersByTime(3000);
    hub()?.say('{"bombs":1201}');
    await vi.advanceTimersByTimeAsync(0);

    expect(bombs().textContent).toBe('1,201');
    expect(moved.mock.calls).toEqual([[{ actions: ['bombs'], own: true }]]);

    // The next is another visitor's.
    hub()?.say('{"bombs":1202}');
    expect(moved).toHaveBeenLastCalledWith({ actions: ['bombs'], own: false });
});

it('goes back to the server’s total without a word when the report is refused', async () => {
    request.mockResolvedValue(Response.json({}, { status: 429 }));
    start();
    blow();
    await vi.advanceTimersByTimeAsync(3000);

    expect(bombs().textContent).toBe('1,200');
    expect(bombs().dataset.total).toBe('1200');
    expect(moved).toHaveBeenCalledTimes(1);
});

it('keeps an action through a page hidden for long, and takes the totals of its return', async () => {
    let answer: (response: Response) => void = vi.fn();
    request.mockReturnValueOnce(
        new Promise((resolve) => {
            answer = resolve;
        }),
    );
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    start();
    blow();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(request).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(hub()?.closed).toBe(true);
    expect(bombs().textContent).toBe('1,201');

    answer(Response.json({ bombs: 1201 }));
    request.mockResolvedValue(Response.json({ bombs: 1250 }));
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(FakeEventSource.opened).toHaveLength(2);
    blow();
    hub()?.open();
    await vi.advanceTimersByTimeAsync(0);

    expect(bombs().textContent).toBe('1,251');
});

it('sends at once when the page is left', () => {
    start();
    throwPiece();
    document.dispatchEvent(new Event('visibilitychange'));

    expect(request).toHaveBeenCalledTimes(1);
});

it('sends what is left when the game stops, then counts no more', () => {
    start();
    throwPiece();
    stop();
    expect(request).toHaveBeenCalledTimes(1);

    throwPiece();
    vi.advanceTimersByTime(10_000);
    expect(request).toHaveBeenCalledTimes(1);
});

it('keeps its numbers when the server is gone', async () => {
    request.mockRejectedValue(new TypeError('Failed to fetch'));
    start();
    throwPiece();
    hub()?.dispatchEvent(new Event('error'));
    await vi.advanceTimersByTimeAsync(3000);

    expect(bombs().textContent).toBe('1,200');
    expect(throws().textContent).toBe('—');
});

it('leaves the hub and sends what is left with the page', async () => {
    start();
    throwPiece();
    select('section').remove();
    await Promise.resolve();

    expect(hub()?.closed).toBe(true);
    expect(request).toHaveBeenCalledTimes(1);
    throwPiece();
    vi.advanceTimersByTime(10_000);
    expect(request).toHaveBeenCalledTimes(1);
});
