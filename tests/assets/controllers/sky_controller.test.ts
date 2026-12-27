import { Application } from '@hotwired/stimulus';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SkyController from '../../../assets/controllers/sky_controller';
import type { SkyChange } from '../../../assets/sky/schedule';

const HOUR = 3_600_000;
const NOON = Date.UTC(2026, 11, 21, 11);
const changes: SkyChange[] = [
    { at: NOON + 5 * HOUR, time: 'dusk' },
    { at: NOON + 6 * HOUR, time: 'night' },
    { at: NOON + 19 * HOUR, time: 'dusk' },
    { at: NOON + 20 * HOUR, time: 'day' },
];

let application: Application | undefined;
const heard = vi.fn();
const html = document.documentElement;

beforeEach(() => {
    vi.useFakeTimers({ now: NOON });
    heard.mockClear();
    window.addEventListener('sky:changed', heard);
});

afterEach(() => {
    application?.stop();
    window.removeEventListener('sky:changed', heard);
    for (const name of html.getAttributeNames()) {
        html.removeAttribute(name);
    }
    vi.useRealTimers();
});

// As the server renders it: the controller is on the root element.
const open = async (list: SkyChange[] = changes): Promise<void> => {
    html.dataset.controller = 'sky';
    html.dataset.action = 'visibilitychange@document->sky#turn';
    html.dataset.skyChangesValue = JSON.stringify(list);
    html.dataset.timeOfDay = 'day';
    application = Application.start();
    application.register('sky', SkyController);
    await Promise.resolve();
};

describe('the sky controller', () => {
    it('leaves the sky the server rendered, and says nothing', async () => {
        await open();
        expect(html.dataset.timeOfDay).toBe('day');
        expect(heard).not.toHaveBeenCalled();
    });

    it('turns the sky at each change, and says so', async () => {
        await open();
        vi.advanceTimersByTime(5 * HOUR - 1);
        expect(html.dataset.timeOfDay).toBe('day');
        vi.advanceTimersByTime(1);
        expect(html.dataset.timeOfDay).toBe('dusk');
        expect(heard).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(HOUR);
        expect(html.dataset.timeOfDay).toBe('night');
        vi.advanceTimersByTime(24 * HOUR);
        expect(html.dataset.timeOfDay).toBe('night');
        expect(heard).toHaveBeenCalledTimes(6);
    });

    it('rights a page that was rendered long ago as soon as it opens', async () => {
        vi.setSystemTime(NOON + 8 * HOUR);
        await open();
        expect(html.dataset.timeOfDay).toBe('night');
        expect(heard).toHaveBeenCalledTimes(1);
    });

    it('catches up when the tab shows again, and keeps one timer', async () => {
        await open();
        vi.setSystemTime(NOON + 8 * HOUR);
        document.dispatchEvent(new Event('visibilitychange'));
        expect(html.dataset.timeOfDay).toBe('night');
        expect(vi.getTimerCount()).toBe(1);
    });

    it('stops with the page', async () => {
        await open();
        delete html.dataset.controller;
        await Promise.resolve();
        expect(vi.getTimerCount()).toBe(0);
    });

    it('leaves the page alone without a change to come', async () => {
        await open([]);
        expect(html.dataset.timeOfDay).toBe('day');
        expect(vi.getTimerCount()).toBe(0);
    });
});
