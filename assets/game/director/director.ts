import '../../styles/blocks/director.css';
import type { TriggerName } from '../brain/behaviour';
import type { Brain, BrainSnapshot } from '../brain/brain';
import type { GameEvents } from '../events/game_events';
import type { Game } from '../game';
import { FakeMotor } from '../ports/fake_motor';
import type { Layer, Motor, MotorRequest } from '../ports/motor';
import { poseGroups } from './poses';
import { eventSamples, requestSamples } from './samples';
import { scenarios, type ScenarioGame } from './scenarios';
import { tabs, type TabSpec } from './tabs';

// What the panel needs of the game: the engine, and the actions the scenarios play.
export type DirectedGame = Pick<Game, 'engine'> & ScenarioGame;

const TICKER_LENGTH = 40;
const OPEN_KEY = 'director.open';

const element = <Name extends keyof HTMLElementTagNameMap>(
    name: Name,
    text = '',
): HTMLElementTagNameMap[Name] => {
    const created = document.createElement(name);
    created.textContent = text;
    return created;
};

const describe = ({
    body,
    overlays,
    suspended,
    waiting,
}: BrainSnapshot): string => {
    const others = Object.entries({ overlay: overlays, suspended, waiting })
        .filter(([, ids]) => ids.length > 0)
        .map(([name, ids]) => `${name}: ${ids.join(', ')}`);
    return [body ?? 'idle', ...others].join(' · ');
};

// Whether the panel was left open. The storage can be refused (private window, blocked site
// data): the panel then starts closed and forgets.
const wasOpen = (): boolean => {
    try {
        return localStorage.getItem(OPEN_KEY) === '1';
    } catch {
        return false;
    }
};

const remember = (open: boolean): void => {
    try {
        localStorage.setItem(OPEN_KEY, open ? '1' : '0');
    } catch {
        // Nothing to keep it in: it starts closed next time.
    }
};

// Runs an action and tells what went wrong, so a bad payload or a Motor that refuses never
// reaches the page.
const attempt = (report: (text: string) => void, action: () => void): void => {
    try {
        action();
    } catch (error) {
        report(
            error instanceof SyntaxError
                ? `Invalid JSON: ${error.message}`
                : String(error),
        );
    }
};

// What the parts of the panel share: the game, its actors, and the line that tells what happened.
interface Panel {
    game: DirectedGame;
    brains: ReadonlyMap<string, Brain>;
    report: (text: string) => void;
    // Shows again what each actor is doing.
    refresh: () => void;
    signal: AbortSignal;
}

// Sends one request straight to an actor's Motor, the Brain not being asked, and tells how it
// ended.
const send = (
    actor: string,
    motor: Motor,
    request: MotorRequest,
    layer: Layer,
    { report }: Panel,
): void => {
    report('');
    motor.perform(
        request,
        (outcome) => {
            report(`${actor} ${request.type}: ${outcome}`);
        },
        layer,
    );
};

// A button that does something when pressed.
const action = (
    text: string,
    signal: AbortSignal,
    run: () => void,
): HTMLButtonElement => {
    const button = element('button', text);
    button.type = 'button';
    button.addEventListener('click', run, { signal });
    return button;
};

// A list of items, one per line of the panel.
const listOf = (items: readonly HTMLElement[]): HTMLUListElement => {
    const list = element('ul');
    for (const item of items) {
        const line = element('li');
        line.append(item);
        list.append(line);
    }
    return list;
};

const section = (title: string, items: readonly HTMLElement[]): HTMLElement => {
    const created = element('section');
    created.append(element('h3', title), listOf(items));
    return created;
};

const picker = (
    name: string,
    label: string,
    options: readonly string[],
): HTMLSelectElement => {
    const select = element('select');
    select.name = name;
    select.setAttribute('aria-label', label);
    for (const value of options) {
        const option = element('option', value);
        option.value = value;
        select.append(option);
    }
    return select;
};

interface JsonForm {
    choice: HTMLSelectElement;
    label: string;
    rows: number;
    button: string;
    // The JSON to start from, for what is chosen.
    sample: (chosen: string) => string;
    submit: (json: string) => void;
}

// A choice, and the JSON that goes with it to edit and send.
const jsonForm = (
    { choice, label, rows, button, sample, submit }: JsonForm,
    { report, signal }: Panel,
): HTMLFormElement => {
    const payload = element('textarea');
    payload.name = 'payload';
    payload.rows = rows;
    payload.setAttribute('aria-label', label);
    const fill = (): void => {
        payload.value = sample(choice.value);
    };
    fill();
    choice.addEventListener('change', fill, { signal });
    const form = element('form');
    form.append(choice, payload, element('button', button));
    form.addEventListener(
        'submit',
        (event) => {
            event.preventDefault();
            attempt(report, () => {
                submit(payload.value);
            });
        },
        { signal },
    );
    return form;
};

// Any event, fired on the bus.
const eventForm = (panel: Panel): HTMLFormElement => {
    const choice = picker('event', 'Event', Object.keys(eventSamples));
    return jsonForm(
        {
            choice,
            label: 'Payload (JSON)',
            rows: 5,
            button: 'Fire',
            sample: (name) => {
                const value = eventSamples[name as TriggerName];
                return value === undefined
                    ? ''
                    : JSON.stringify(value, null, 2);
            },
            submit: (json) => {
                const text = json.trim();
                const body: unknown =
                    text === '' ? undefined : JSON.parse(text);
                panel.game.events.emit(
                    choice.value as TriggerName,
                    body as GameEvents[TriggerName],
                    'director',
                );
                panel.report('');
            },
        },
        panel,
    );
};

// Any request, sent to an actor's Motor on either layer.
const motorForm = (
    actor: string,
    motor: Motor,
    requests: Record<string, MotorRequest>,
    panel: Panel,
): HTMLFormElement => {
    const choice = picker('request', `${actor} request`, Object.keys(requests));
    const layer = picker('layer', `${actor} layer`, ['body', 'overlay']);
    const form = jsonForm(
        {
            choice,
            label: `${actor} request (JSON)`,
            rows: 3,
            button: 'Send',
            sample: (type) => JSON.stringify(requests[type]),
            submit: (json) => {
                const request = JSON.parse(json) as MotorRequest;
                send(actor, motor, request, layer.value as Layer, panel);
            },
        },
        panel,
    );
    form.dataset.motor = actor;
    choice.after(layer);
    return form;
};

// Real game actions.
const scenarioList = ({ game, report, signal }: Panel): HTMLElement =>
    listOf(
        scenarios.map(({ label, note, run }) => {
            const item = element('span');
            item.append(
                action(label, signal, () => {
                    attempt(report, () => {
                        report(run(game) ?? '');
                    });
                }),
            );
            if (note !== undefined) {
                item.append(element('small', note));
            }
            return item;
        }),
    );

// Straight to the monkey's Motor.
const poseSections = (panel: Panel): HTMLElement[] => {
    const take = (request: MotorRequest): void => {
        const motor = panel.game.engine.motor('monkey');
        if (!motor) {
            throw new Error('The monkey has no body.');
        }
        send('monkey', motor, request, 'body', panel);
    };
    return poseGroups.map(({ name, buttons }) =>
        section(
            name,
            buttons.map(({ label, request }) =>
                action(label, panel.signal, () => {
                    attempt(panel.report, () => {
                        take(request(document.documentElement.clientWidth));
                    });
                }),
            ),
        ),
    );
};

// A button for each behaviour, by the usual rules of priority.
const behaviourSections = (panel: Panel): HTMLElement[] =>
    [...panel.brains].map(([actor, brain]) => {
        const behaviours = panel.game.engine.behaviours(actor);
        const buttons = behaviours.map(({ id, kind, priority }) => {
            const name = id.slice(actor.length + 1);
            const start = action(name, panel.signal, () => {
                panel.report(brain.start(id) ? '' : `${id} did not start.`);
                // A queued activity says nothing on the bus.
                panel.refresh();
            });
            start.dataset.start = id;
            start.append(element('small', ` (${kind}, ${String(priority)})`));
            return start;
        });
        const created = section(actor, buttons);
        created.dataset.behaviours = actor;
        return created;
    });

// Any event, any request, as JSON.
const rawForms = (panel: Panel): HTMLElement[] => {
    const forms = [eventForm(panel)];
    for (const actor of panel.brains.keys()) {
        const requests = requestSamples[actor];
        const motor = panel.game.engine.motor(actor);
        if (requests && motor) {
            forms.push(motorForm(actor, motor, requests, panel));
        }
    }
    return forms;
};

const tab = (
    id: string,
    label: string,
    contents: readonly HTMLElement[],
): TabSpec => {
    const panel = element('div');
    panel.dataset.tab = id;
    panel.append(...contents);
    return { id, label, panel };
};

// The development panel (docs/architecture.md, The director panel): plays scenarios through the
// game, sends poses to the monkey's body, starts any behaviour of any actor, fires any event,
// and shows what each actor is doing and what happens on the bus. It is not part of the
// production bundle: only the Stimulus controller loads it, behind `import.meta.env.DEV`.
// Returns the function that removes it.
export const mountDirector = (
    game: DirectedGame,
    host: HTMLElement = document.body,
): (() => void) => {
    const { events, engine } = game;
    // This assumes every real Motor was attached synchronously in `startGame`, before the panel
    // loads: an actor still without a Brain here has none coming. It gets a body that only takes
    // a moment, to take part, and a voice, for its lines to show on the bus.
    const brains = new Map<string, Brain>();
    for (const actor of engine.actors()) {
        brains.set(
            actor,
            engine.brain(actor) ??
                engine.attach(actor, new FakeMotor({ clock: engine.clock }), {
                    speaks: true,
                }),
        );
    }

    const abort = new AbortController();
    const { signal } = abort;
    const aside = element('aside');
    aside.className = 'director';
    aside.id = 'director';
    aside.dataset.director = '';
    aside.setAttribute('aria-label', 'Director panel (development only)');

    const toggle = action('Director', signal, () => {
        change(aside.hidden !== false);
    });
    toggle.className = 'director-toggle';
    toggle.setAttribute('aria-controls', aside.id);
    const show = (open: boolean): void => {
        aside.hidden = !open;
        toggle.dataset.open = String(open);
        toggle.setAttribute('aria-expanded', String(open));
    };
    const change = (open: boolean): void => {
        show(open);
        remember(open);
    };
    const close = (): void => {
        change(false);
        toggle.focus();
    };
    show(wasOpen());
    aside.addEventListener(
        'keydown',
        (event) => {
            if (event.key === 'Escape') {
                close();
            }
        },
        { signal },
    );

    const header = element('header');
    const closer = action('✕', signal, close);
    closer.setAttribute('aria-label', 'Close the director');
    closer.dataset.close = '';
    header.append(element('h2', 'Director'), closer);

    // What each actor is doing, always in view.
    const statuses = element('div');
    const outputs = new Map<Brain, HTMLElement>();
    for (const [actor, brain] of brains) {
        const status = element('p');
        status.dataset.actor = actor;
        const current = element('output');
        current.dataset.current = '';
        outputs.set(brain, current);
        status.append(element('strong', `${actor}: `), current);
        statuses.append(status);
    }
    const refresh = (): void => {
        for (const [brain, output] of outputs) {
            output.textContent = describe(brain.snapshot());
        }
    };
    refresh();

    const message = element('p');
    message.dataset.error = '';
    message.setAttribute('role', 'alert');
    const report = (text: string): void => {
        message.textContent = text;
        message.hidden = text === '';
    };
    report('');

    // The events, newest first, folded away.
    const ticker = element('ol');
    ticker.dataset.ticker = '';
    ticker.setAttribute('aria-label', 'Events');
    const log = element('details');
    log.append(element('summary', 'Event log'), ticker);
    const stopListening = events.onAny((name, body, origin) => {
        const item = element(
            'li',
            [
                `${(engine.clock.now() / 1000).toFixed(1)}s`,
                name,
                body === undefined ? '' : JSON.stringify(body),
                origin === 'director' ? '(director)' : '',
            ]
                .filter((part) => part !== '')
                .join(' '),
        );
        item.dataset.origin = origin;
        ticker.prepend(item);
        while (ticker.children.length > TICKER_LENGTH) {
            ticker.lastElementChild?.remove();
        }
        refresh();
    });

    const panel: Panel = { game, brains, report, refresh, signal };
    const items = [
        tab('scenarios', 'Scenarios', [scenarioList(panel)]),
        tab('poses', 'Poses', poseSections(panel)),
        tab('behaviours', 'Behaviours', behaviourSections(panel)),
        tab('raw', 'Raw', rawForms(panel)),
    ];
    aside.append(
        header,
        statuses,
        message,
        tabs(items, signal),
        ...items.map((item) => item.panel),
        log,
    );
    host.append(toggle, aside);
    return (): void => {
        stopListening();
        abort.abort();
        aside.remove();
        toggle.remove();
    };
};
