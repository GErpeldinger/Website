import { describe, expect, it, vi } from 'vitest';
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
