import { Controller } from '@hotwired/stimulus';
import { Batch } from '../board/batch';
import { serverLink } from '../board/server_link';
import { Tally } from '../board/tally';
import type { Counts } from '../board/totals';
import { whileSeen } from '../board/while_seen';
import type { Game } from '../game/game';
import {
    visitorActions,
    type VisitorAction,
} from '../game/ports/visitor_actions';

const grouped = (number: number): string =>
    new Intl.NumberFormat(document.documentElement.lang).format(number);

// The live board. The server rendered its totals in the page: this sends what the visitor does in
// the game, and shows the totals as every visitor moves them, his own at once, and who is online.
export default class extends Controller<HTMLElement> {
    static override targets = ['total', 'online'];
    static override values = { url: String, stream: String };
    declare readonly totalTargets: HTMLElement[];
    declare readonly onlineTarget: HTMLElement;
    declare readonly urlValue: string;
    declare readonly streamValue: string;

    #batch: Batch | undefined;
    #tally: Tally | undefined;
    // The dash the server wrote for the visitors online: only an open stream has their number.
    #unknown: readonly ChildNode[] = [];
    #leave: (() => void) | undefined;
    #stopCounting: (() => void) | undefined;

    override connect(): void {
        const link = serverLink(this.urlValue, this.streamValue);
        const tally = new Tally((shown) => {
            this.#show(shown);
        });
        tally.hear(this.#rendered());
        this.#tally = tally;
        this.#batch = new Batch((report) => {
            tally.sent(report);
            void link.send(report).then((totals) => {
                tally.settle(report, totals);
            });
        });
        this.#unknown = [...this.onlineTarget.childNodes];
        this.#leave = whileSeen(() =>
            link.follow(
                (totals) => {
                    tally.hear(totals);
                },
                (online) => {
                    this.#showOnline(online);
                },
            ),
        );
    }

    override disconnect(): void {
        this.stop();
        this.#leave?.();
    }

    start({ detail }: CustomEvent<{ game: Pick<Game, 'events'> }>): void {
        this.#stopCounting = visitorActions(detail.game.events, (action) => {
            this.#batch?.add(action);
            this.#tally?.did(action);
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

    // The totals the server wrote in the page. A counter it had none for shows a dash.
    #rendered(): Counts {
        const totals: Counts = {};
        for (const { dataset } of this.totalTargets) {
            if (dataset.total !== undefined) {
                totals[dataset.actionName as VisitorAction] = Number(
                    dataset.total,
                );
            }
        }
        return totals;
    }

    // Without a flash: it moves by itself, as often as every 2 s when many come and go.
    #showOnline(online: number | null): void {
        this.element.toggleAttribute('data-live', online !== null);
        if (online === null) {
            this.onlineTarget.replaceChildren(...this.#unknown);
        } else {
            this.onlineTarget.textContent = grouped(online);
        }
    }

    // The text changes in silence: the board is no live region, or it would talk over the monkey.
    #show(totals: Counts): void {
        for (const element of this.totalTargets) {
            const total = totals[element.dataset.actionName as VisitorAction];
            const shown = Number(element.dataset.total ?? -1);
            if (total === undefined) {
                continue;
            }
            const way = Math.sign(total - shown);
            if (way === 0) {
                continue;
            }
            element.dataset.total = String(total);
            element.textContent = grouped(total);
            // Not when it goes back, as his action was not counted.
            if (
                way === 1 &&
                !matchMedia('(prefers-reduced-motion: reduce)').matches
            ) {
                element.animate([{ color: 'var(--flash)', scale: '1.2' }, {}], {
                    duration: 450,
                    easing: 'ease-out',
                });
            }
        }
    }
}
