import { Controller } from '@hotwired/stimulus';
import { browserEnvironment } from '../game/frame/frame';
import { faintPixel } from '../game/frame/pixel';
import { probeFrames, type FrameProbe } from '../game/frame/probe';
import type { Game } from '../game/game';
import type { LineBook } from '../game/lines/speaker';
import { browserHas, featuresPresent } from '../game/tier/features';
import { tierFor } from '../game/tier/tier';
import { askedIn } from '../game/tier/version';

// The content shows first: the game, and Matter.js with it, load after the first paint.
const afterFirstPaint = (): Promise<void> =>
    new Promise((resolve) => {
        requestAnimationFrame(() => {
            setTimeout(resolve, 0);
        });
    });

export default class extends Controller {
    // The lines of the page's language, rendered by Twig from the translation catalogue.
    static override values = { lines: Object };
    // The static tier's message, rendered by Twig: it shows until the checks pass.
    static override targets = ['fallback'];
    declare readonly linesValue: LineBook;
    declare readonly fallbackTargets: HTMLElement[];

    #abort: AbortController | undefined;
    #probe: FrameProbe | undefined;
    #game: Game | undefined;
    #unmountDirector: (() => void) | undefined;

    override connect(): void {
        // Static tier: the page stays as the server rendered it, message included.
        if (!featuresPresent(browserHas)) {
            return;
        }
        for (const message of this.fallbackTargets) {
            message.hidden = true;
        }
        const abort = new AbortController();
        this.#abort = abort;
        void this.#start(abort.signal);
    }

    override disconnect(): void {
        this.#abort?.abort();
        this.#probe?.stop();
        this.#unmountDirector?.();
        this.#unmountDirector = undefined;
        if (this.#game) {
            this.#game.stop();
            this.#game = undefined;
            this.dispatch('stopped', { target: window });
        }
    }

    async #start(signal: AbortSignal): Promise<void> {
        // The element can leave at any await: the check reads the signal again each time.
        const left = (): boolean => signal.aborted;
        // The fonts decide the layout the bodies are measured from.
        await Promise.all([afterFirstPaint(), document.fonts.ready]);
        if (left()) {
            return;
        }
        // The chunk's download and evaluation overlap the probe (a slow phone may read as lite
        // there); the first paint and the fonts' relayout come before it, not in it. A visitor who asked for
        // a version has it, whatever his device is worth.
        const asked = askedIn(location.search);
        const probe = asked
            ? undefined
            : probeFrames(browserEnvironment, faintPixel());
        this.#probe = probe;
        // A tab left open across a deploy asks for a chunk that is gone: the page stays as the
        // server rendered it, readable and static.
        const loaded = await import('../game/game').catch(() => undefined);
        const rhythm = await probe?.result;
        if (!loaded || left()) {
            return;
        }
        const measured = tierFor(rhythm);
        const tier = asked ?? measured.tier;
        const { reason } = measured;
        if (reason) {
            console.info(reason);
        }
        const game = loaded.startGame(this.element as HTMLElement, {
            lines: this.linesValue,
            tier,
        });
        this.#game = game;
        // The dock is its own controller, outside the shaken root: it hears of the game here.
        // The root is the scene the hand listens on: the content and the monkey are in it.
        this.dispatch('started', {
            target: window,
            detail: { game, root: this.element.parentElement ?? this.element },
        });
        // The director panel is for development: this branch, and the import in it, are gone
        // from a production build, which is how the panel stays out of the bundle.
        if (import.meta.env.DEV) {
            const { mountDirector } = await import('../game/director/director');
            if (!left()) {
                this.#unmountDirector = mountDirector(game);
            }
        }
    }
}
