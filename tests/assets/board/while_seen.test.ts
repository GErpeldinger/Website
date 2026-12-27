import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { whileSeen } from '../../../assets/board/while_seen';

const close = vi.fn();
const open = vi.fn(() => close);
let hidden: boolean;
let stop: (() => void) | undefined;

const turn = (away: boolean): void => {
    hidden = away;
    document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
    vi.useFakeTimers();
    hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    open.mockClear();
    close.mockClear();
});

afterEach(() => {
    stop?.();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

it('opens at once on a page in view', () => {
    stop = whileSeen(open);

    expect(open).toHaveBeenCalledTimes(1);
});

it('waits for a page opened in the background to be seen', () => {
    hidden = true;
    stop = whileSeen(open);
    vi.advanceTimersByTime(60_000);
    expect(open).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();

    turn(false);
    expect(open).toHaveBeenCalledTimes(1);
});

it('closes after 30 s out of view, and opens again on the way back', () => {
    stop = whileSeen(open);
    turn(true);
    vi.advanceTimersByTime(29_999);
    expect(close).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledTimes(1);

    turn(false);
    expect(open).toHaveBeenCalledTimes(2);
});

it('stays open through a short look elsewhere', () => {
    stop = whileSeen(open);
    turn(true);
    vi.advanceTimersByTime(20_000);
    turn(false);
    vi.advanceTimersByTime(60_000);

    expect(close).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
});

it('measures the 30 s from the last time it was seen', () => {
    stop = whileSeen(open);
    turn(true);
    vi.advanceTimersByTime(20_000);
    turn(false);
    turn(true);
    vi.advanceTimersByTime(29_999);
    expect(close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(close).toHaveBeenCalledTimes(1);
});

it('closes for good when stopped', () => {
    whileSeen(open)();
    expect(close).toHaveBeenCalledTimes(1);

    turn(true);
    vi.advanceTimersByTime(60_000);
    turn(false);
    expect(open).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
});

it('closes nothing twice when stopped out of view', () => {
    const end = whileSeen(open);
    turn(true);
    end();
    vi.advanceTimersByTime(60_000);

    expect(close).toHaveBeenCalledTimes(1);
});
