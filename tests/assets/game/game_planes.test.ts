import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type {
    Behaviour,
    Context,
    Run,
} from '../../../assets/game/brain/behaviour';
import { wait } from '../../../assets/game/brain/behaviour';
import type { MonkeyRequest } from '../../../assets/game/ports/monkey';
import { byId, select } from './dom';
import { play } from './game_fixture';

const airliner = (): HTMLElement | null =>
    document.querySelector('[data-air="high"] > .airliner');

describe('a jet over the page', () => {
    it('shakes it for a moment, after which the game sleeps', () => {
        const { game, browser, run } = play({ sky: true });

        game.events.emit('jet.passing', { at: { x: 500, y: 100 } });
        run(1);
        expect(select('main').style.translate).not.toBe('');
        run();

        expect(select('main').style.translate).toBe('');
        expect(browser.pending).toBe(false);
    });

    it('comes by day, but not on a weak device', () => {
        document.documentElement.dataset.timeOfDay = 'day';
        onTestFinished(() => {
            delete document.documentElement.dataset.timeOfDay;
        });
        const jets = (): number => document.querySelectorAll('.jet').length;

        play({ sky: true }).game.events.emit('plane.wished', { kind: 'jet' });
        expect(jets()).toBeGreaterThan(0);

        play({ sky: true, tier: 'lite' }).game.events.emit('plane.wished', {
            kind: 'jet',
        });
        expect(jets()).toBe(0);
    });
});

describe('the airliners of the page', () => {
    it('cross its sky over its text, and his behaviours are told where they are', () => {
        const told: Context[] = [];
        const witness: Behaviour = {
            id: 'monkey/witness',
            actor: 'monkey',
            kind: 'line',
            priority: 1,
            triggers: ['plane.wished'],
            canStart: (context) => {
                told.push(context);
                return false;
            },
            *run(): Run<MonkeyRequest> {
                yield wait(1);
            },
        };
        const { game } = play({ sky: true, behaviours: [witness] });
        byId('plain').dataset.quiet = '';
        vi.spyOn(byId('plain'), 'offsetTop', 'get').mockReturnValue(50);

        game.events.emit('plane.wished', { kind: 'airliner' });
        game.events.emit('plane.wished', { kind: 'airliner' });

        expect(airliner()?.style.getPropertyValue('--size')).toBe('21.0px');
        expect(told.at(-1)?.airliner?.y).toBeLessThan(50);
    });

    it('do not keep the game awake', () => {
        const { game, browser, run } = play({ sky: true });

        game.events.emit('plane.wished', { kind: 'airliner' });
        run();

        expect(browser.pending).toBe(false);
        expect(airliner()).not.toBeNull();
    });

    it('go with the game', () => {
        const { game } = play({ sky: true });
        game.events.emit('plane.wished', { kind: 'airliner' });

        game.stop();

        expect(airliner()).toBeNull();
        expect(select('[data-air="high"]').children).toHaveLength(0);
    });

    it('do not come under reduced motion', () => {
        const { game } = play({ sky: true, reducedMotion: true });

        game.events.emit('plane.wished', { kind: 'airliner' });

        expect(airliner()).toBeNull();
    });
});
