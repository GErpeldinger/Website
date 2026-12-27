import { Controller } from '@hotwired/stimulus';
import { Batch } from '../board/batch';
import { serverLink } from '../board/server_link';
import type { Counts } from '../board/totals';
import { whileSeen } from '../board/while_seen';
import type { Game } from '../game/game';
import {
    visitorActions,
    type VisitorAction,
} from '../game/ports/visitor_actions';

// The live board. The server rendered its totals in the page: this sends what the visitor does in
// the game, and shows the totals as every visitor moves them.
export default class extends Controller<HTMLElement> {
    static override targets = ['total'];
    static override values = { url: String, stream: String };
    declare readonly totalTargets: HTMLElement[];
    declare readonly urlValue: string;
    declare readonly streamValue: string;

    #batch: Batch | undefined;
    #leave: (() => void) | undefined;
    #stopCounting: (() => void) | undefined;

    override connect(): void {
        const link = serverLink(this.urlValue, this.streamValue);
        const show = (totals: Counts): void => {
            this.#show(totals);
        };
        this.#batch = new Batch((counts) => {
            void link.send(counts).then(show);
        });
        this.#leave = whileSeen(() => link.follow(show));
    }

    override disconnect(): void {
        this.stop();
        this.#leave?.();
    }

    start({ detail }: CustomEvent<{ game: Pick<Game, 'events'> }>): void {
        this.#stopCounting = visitorActions(detail.game.events, (action) => {
            this.#batch?.add(action);
        });
    }

    stop(): void {
        this.#stopCounting?.();
        this.send();
    }

    // Also when the page is hidden: it may never be seen again.
    send(): void {
        this.#batch?.flush();
    }

    // The text changes in silence: the board is no live region, or it would talk over the monkey.
    #show(totals: Counts): void {
        const { lang } = document.documentElement;
        for (const element of this.totalTargets) {
            const total = totals[element.dataset.actionName as VisitorAction];
            const shown = Number(element.dataset.total ?? -1);
            // A total only grows: a lower one was sent before the one shown.
            if (total === undefined || total <= shown) {
                continue;
            }
            element.dataset.total = String(total);
            element.textContent = new Intl.NumberFormat(lang).format(total);
            if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
                element.animate([{ color: 'var(--hat)', scale: '1.2' }, {}], {
                    duration: 450,
                    easing: 'ease-out',
                });
            }
        }
    }
}
