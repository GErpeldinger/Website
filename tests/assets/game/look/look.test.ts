import { describe, expect, it } from 'vitest';
import { Look, type Appearance } from '../../../../assets/game/look/look';
import type { Mood } from '../../../../assets/game/ports/monkey';
import { rect, select } from '../dom';

const mount = (source?: string): { look: Look; host: HTMLElement } => {
    const host = document.createElement('div');
    return { look: new Look(host, source), host };
};

const calm: Appearance = {
    pose: 'stand',
    mood: 'calm',
    facing: 'right',
    gait: undefined,
    held: false,
    behind: false,
    cigarette: 'lit',
};

const pupils = (look: Look): SVGElement[] => [
    ...look.element.querySelectorAll<SVGElement>('.pupil'),
];

describe('his hands on the row of cards', () => {
    const played = (row: Appearance['row'], sink = 2): Look => {
        const { look } = mount();
        look.show({ ...calm, pose: 'play', sink, row });
        return look;
    };
    const arm = (look: Look, side: 'l' | 'r'): Element | null =>
        look.element.querySelector(`.play-${side}`);

    it('are at its ends, and he leans to its middle', () => {
        const look = played({ from: -112, to: 64 });
        const { style } = look.element;

        expect(style.getPropertyValue('--seat')).toBe('-13.20px');
        expect(style.getPropertyValue('--turn')).toBe('-10.08deg');
        expect(
            arm(look, 'l')?.querySelector('.sleeve')?.getAttribute('d'),
        ).toMatch(/^M-1.0 45.5L-?[\d.]+ [\d.]+L-87.0 67.0$/);
        expect(
            arm(look, 'r')?.querySelector('.sleeve')?.getAttribute('d'),
        ).toMatch(/L95.0 67.0$/);
        const palm = arm(look, 'r')?.querySelector('circle');
        expect(palm?.getAttribute('cx')).toBe('95.0');
        expect(palm?.getAttribute('cy')).toBe('67.0');
    });

    it('has him sit lower than on an edge: the cards are in front of his lap', () => {
        expect(played({ from: -48, to: 48 }).drop).toBe(16);
    });

    it('stay as they were without a row', () => {
        const look = played(undefined);
        const before = arm(look, 'l')?.innerHTML;
        look.show(calm);

        expect(arm(look, 'l')?.innerHTML).toBe(before);
        expect(look.element.style.getPropertyValue('--seat')).toBe('');
    });

    it('come after everything of him, on top', () => {
        expect(mount().look.element.lastElementChild?.classList).toContain(
            'play',
        );
    });
});

describe('the art', () => {
    it('goes into the host, hidden from assistive technology: it is no content', () => {
        const { look, host } = mount();

        expect(host.firstElementChild).toBe(look.element);
        expect(look.element.tagName.toLowerCase()).toBe('svg');
        expect(look.element.classList.contains('monkey')).toBe(true);
        expect(look.element.getAttribute('aria-hidden')).toBe('true');
        expect(look.element.getAttribute('focusable')).toBe('false');
        expect(look.element.getAttribute('viewBox')).toBe('0 0 56 72');
    });

    it('has no tail: he is a chimpanzee', () => {
        expect(mount().look.element.querySelector('.tail')).toBeNull();
    });

    it('is made of the parts the stylesheet moves', () => {
        const { look } = mount();
        const parts = [
            '.behind > .flip .pose .breath .cape',
            '.leg-a',
            '.leg-b',
            '.lap .shin-b',
            '.arms-up',
            '.head',
            '.eyes-white',
            '.eyes-red .iris',
            '.eyes-red .brows',
            '.shades .pupil',
            '.flip > .speed path',
            '.cig .ember',
            '.head > .cig-smoke .puff',
            '.exhale circle',
            '.arm-l .upper .fore',
            '.arm-r .upper .fore .cig-hand',
            '.cig > .cig-grip',
            '.cig-hand > .cig-grip',
            '.arm-r .upper .fore .lighter .flame',
        ];
        // What burns: the fur, ears, face, beard, hair, a lens, the hoodie and the cigarette.
        const burnable = [
            '.head > .ear',
            '.head > .fur',
            '.head > .hair',
            '.head > .hair-frizz',
            '.head > .face',
            '.head > .beard',
            '.head .shades .crack',
            '.head > .stub',
            '.head > .smoulder .puff',
            '.breath > .smudge',
        ];
        // What super-monkey shows.
        const heroic = [
            '.breath > .cape',
            '.breath > .badge',
            '.breath > .print',
            '.breath > .ring',
            '.head > .brows-super',
        ];
        parts.push(...burnable, ...heroic);

        for (const part of parts) {
            expect(look.element.querySelector(part), part).not.toBeNull();
        }
        expect(look.element.querySelectorAll('.cig-smoke .puff')).toHaveLength(
            3,
        );
        expect(look.element.querySelectorAll('.exhale circle')).toHaveLength(4);
        expect(look.element.querySelectorAll('.head > .ear')).toHaveLength(2);
        expect(look.element.querySelectorAll('.smoulder .puff')).toHaveLength(
            3,
        );
    });

    it('has a lighter in the right forearm, with its flame at the cigarette’s tip, and calls it so', () => {
        const { look } = mount();

        const flames = look.element.querySelectorAll('.lighter .flame');
        expect(flames).toHaveLength(2);
        expect(look.element.innerHTML).not.toMatch(/zippo/i);
        // The glow and the flame use gradients of the art’s own.
        for (const id of ['monkey-flame-glow', 'monkey-flame-body']) {
            expect(look.element.querySelector(`#${id}`), id).not.toBeNull();
        }
    });

    it('has a mouth for each mood, and the one for talking', () => {
        const { look } = mount();
        // The burnt monkey's mouth is the cross one.
        const mouths = {
            calm: 'calm',
            scared: 'scared',
            cross: 'cross',
            proud: 'proud',
            burnt: 'cross',
        } satisfies Record<Mood, string>;

        for (const [mood, mouth] of Object.entries(mouths)) {
            expect(
                look.element.querySelector(`.mouth-${mouth}`),
                mood,
            ).not.toBeNull();
        }
        expect(look.element.querySelector('.mouth-talk')).not.toBeNull();
    });

    it('has the two white dots of the eyes’ glow on the glasses, and no more', () => {
        const { look } = mount();

        expect(pupils(look)).toHaveLength(2);
        for (const pupil of pupils(look)) {
            expect(pupil.closest('.shades')).not.toBeNull();
        }
    });

    it('is refused, with a reason, when the art holds no picture', () => {
        expect(() => mount('<p>no picture</p>')).toThrow(
            'The monkey art has no <svg>.',
        );
    });
});

describe('what it shows', () => {
    it('starts standing, calm, facing right, on his feet', () => {
        const { look } = mount();
        const { dataset } = look.element;

        expect(dataset.pose).toBe('stand');
        expect(dataset.mood).toBe('calm');
        expect(dataset.facing).toBe('right');
        expect(dataset.state).toBe('free');
        expect(look.element.hasAttribute('data-walking')).toBe(false);
    });

    it('writes the pose, the mood and the way he faces as data attributes', () => {
        const { look } = mount();

        look.show({
            pose: 'carry',
            mood: 'scared',
            facing: 'left',
            gait: undefined,
            held: false,
            behind: false,
            cigarette: 'lit',
        });

        expect(look.element.dataset.pose).toBe('carry');
        expect(look.element.dataset.mood).toBe('scared');
        expect(look.element.dataset.facing).toBe('left');
    });

    it('stretches his arm to where its hand holds the page, whichever way he faces', () => {
        const { look } = mount();
        const arm = (): (string | null | undefined)[] => {
            const sleeve = look.element.querySelector('.reach line');
            const hand = look.element.querySelector('.reach circle');
            return [
                sleeve?.getAttribute('x2'),
                sleeve?.getAttribute('y2'),
                hand?.getAttribute('cx'),
                hand?.getAttribute('cy'),
            ];
        };

        look.show({ ...calm, reach: { x: 10.04, y: -60 } });
        expect(arm()).toEqual(['38.0', '-24.0', '38.0', '-24.0']);

        look.show({ ...calm, facing: 'left', reach: { x: 10, y: -61 } });
        expect(arm()).toEqual(['18.0', '-25.0', '18.0', '-25.0']);

        look.show(calm);
        expect(arm()).toEqual(['18.0', '-25.0', '18.0', '-25.0']);
    });

    it('says how his legs step, and when they stop', () => {
        const { look } = mount();

        look.show({ ...calm, gait: 'walk' });
        expect(look.element.getAttribute('data-walking')).toBe('walk');

        look.show({ ...calm, gait: 'run' });
        expect(look.element.getAttribute('data-walking')).toBe('run');

        look.show(calm);
        expect(look.element.hasAttribute('data-walking')).toBe(false);
    });

    it('says when the visitor has him in hand, and when he is let go', () => {
        const { look } = mount();

        look.show({ ...calm, held: true });
        expect(look.element.dataset.state).toBe('held');

        look.show(calm);
        expect(look.element.dataset.state).toBe('free');
    });
});

describe('seated on an edge', () => {
    it('comes down until his thighs are on it, wherever it is drawn, and back up', () => {
        const { look } = mount();
        const drop = (): string =>
            look.element.style.getPropertyValue('--drop');
        expect(drop()).toBe('0.0px');
        expect(look.drop).toBe(0);

        look.show({ ...calm, pose: 'perch', sink: 0 });
        expect(drop()).toBe('11.0px');

        look.show({ ...calm, pose: 'perch', sink: 9.96 });
        expect(drop()).toBe('21.0px');
        expect(look.drop).toBeCloseTo(20.96);

        look.show(calm);
        expect(drop()).toBe('0.0px');
        expect(look.drop).toBe(0);
    });
});

describe('looking up', () => {
    const watching = (
        at: { x: number; y: number },
        facing: Appearance['facing'] = 'right',
    ): Look => {
        const { look } = mount();
        look.place({ x: 300, y: 600 }, 0);
        look.show({ ...calm, facing, watch: { at } });
        return look;
    };
    const lean = ({ element }: Look): string =>
        element.style.getPropertyValue('--lean');

    it('leans his head away from what he watches, chin towards it, whichever way he faces', () => {
        const right = { x: 500, y: 100 };
        expect(watching(right).element.dataset.watching).toBe('sky');
        expect(lean(watching(right))).toBe('-15.3deg');
        expect(lean(watching(right, 'left'))).toBe('15.3deg');
        expect(lean(watching({ x: 100, y: 100 }))).toBe('15.3deg');
        expect(lean(watching({ x: 300, y: 100 }))).toMatch(/^-?0\.0deg$/);
    });

    it('goes no further than his neck does', () => {
        expect(lean(watching({ x: 2300, y: 100 }))).toBe('-30.0deg');
        expect(lean(watching({ x: -1700, y: 100 }))).toBe('30.0deg');
    });

    it('has his eyes on it rather than on the pointer', () => {
        const { look } = mount();
        look.place({ x: 300, y: 600 }, 0);
        look.lookAt({ x: 900, y: 600 });
        const [pupil] = pupils(look);
        const atPointer = pupil?.getAttribute('transform');

        look.show({ ...calm, watch: { at: { x: 300, y: 100 } } });
        expect(pupil?.getAttribute('transform')).not.toBe(atPointer);

        look.show({ ...calm, watch: {} });
        expect(pupil?.getAttribute('transform')).toBe(atPointer);
    });

    it('brings his head back, then leaves it to the pose', () => {
        const look = watching({ x: 500, y: 100 });

        look.show({ ...calm, watch: {} });
        expect(look.element.dataset.watching).toBe('back');

        look.show(calm);
        expect(look.element.hasAttribute('data-watching')).toBe(false);
    });

    it('waits to be placed to lean', () => {
        const { look } = mount();
        look.show({ ...calm, watch: { at: { x: 500, y: 100 } } });
        expect(lean(look)).toBe('');
    });
});

it('says when he ducks, and when he is over it', () => {
    const { look } = mount();

    look.show({ ...calm, ducking: true });
    expect(look.element.hasAttribute('data-ducking')).toBe(true);

    look.show(calm);
    expect(look.element.hasAttribute('data-ducking')).toBe(false);
});

describe('his cigarette', () => {
    it('is in his mouth, which the art shows when nothing says otherwise', () => {
        const { look } = mount();

        expect(look.element.hasAttribute('data-cigarette')).toBe(false);
    });

    it('is marked lost while it lies somewhere, for the stylesheet to hide the one in his mouth', () => {
        const { look } = mount();

        look.show({ ...calm, cigarette: 'lost' });
        expect(look.element.dataset.cigarette).toBe('lost');

        look.show({ ...calm, cigarette: 'unlit' });
        expect(look.element.dataset.cigarette).toBe('unlit');

        look.show(calm);
        expect(look.element.hasAttribute('data-cigarette')).toBe(false);
    });

    it('is offered by a press on its grip alone', () => {
        const { look } = mount();
        const on = (part: string): boolean =>
            look.offers(select(part, look.element));

        expect(on('.cig > .cig-grip')).toBe(true);
        expect(on('.cig-hand > .cig-grip')).toBe(true);
        expect(on('.cig > .paper')).toBe(false);
        expect(on('.face')).toBe(false);
        expect(look.offers(window)).toBe(false);
        expect(look.offers(null)).toBe(false);
    });

    // Lays out the one in his mouth or in his hand, the middle of its paper at (100, 50): the other has no box.
    const drawn = (
        where: '.cig' | '.cig-hand',
        filter: DOMRect,
    ): { look: Look; paper: HTMLElement } => {
        const { look, host } = mount();
        document.body.append(host);
        const none = (): DOMRect => rect(0, 0, 0, 0);
        for (const part of ['.paper', '.filter']) {
            for (const group of ['.cig', '.cig-hand']) {
                select(
                    `${group} > ${part}`,
                    look.element,
                ).getBoundingClientRect = none;
            }
        }
        const paper = select(`${where} > .paper`, look.element);
        paper.getBoundingClientRect = (): DOMRect => rect(94, 48, 12, 4);
        select(`${where} > .filter`, look.element).getBoundingClientRect =
            (): DOMRect => filter;
        return { look, paper };
    };

    it.each<['.cig' | '.cig-hand', string, DOMRect, number]>([
        ['.cig', 'level', rect(94, 48, 4, 4), 0],
        ['.cig', 'to the left', rect(102, 48, 4, 4), Math.PI],
        ['.cig-hand', 'downwards', rect(98, 42, 4, 4), Math.PI / 2],
        ['.cig-hand', 'aslant', rect(90, 40, 4, 4), Math.PI / 4],
    ])('%s is found where it is drawn, %s', (where, _way, filter, angle) => {
        const { look } = drawn(where, filter);

        const found = look.cigarette;

        expect(found).toMatchObject({ x: 100, y: 50 });
        expect(found?.angle).toBeCloseTo(angle);
    });

    it('is not found while the stylesheet draws none, nor hides the one that has a place', () => {
        const { look, paper } = drawn('.cig', rect(94, 48, 4, 4));

        paper.style.visibility = 'hidden';
        expect(look.cigarette).toBeUndefined();

        paper.style.visibility = 'visible';
        expect(look.cigarette).toBeDefined();
        paper.getBoundingClientRect = (): DOMRect => rect(0, 0, 0, 0);
        expect(look.cigarette).toBeUndefined();
    });

    it('is not found in an art that has none', () => {
        const { look } = mount('<svg><g class="cig"></g></svg>');

        expect(look.cigarette).toBeUndefined();
    });
});

describe('placing him', () => {
    it('puts the middle of the frame on his centre, turned by the body’s angle', () => {
        const { look } = mount();

        look.place({ x: 300, y: 665 }, 0.12345);

        expect(look.element.style.transform).toBe(
            'translate(272.0px, 629.0px) rotate(0.123rad)',
        );
    });

    it('keeps one decimal of position and three of angle', () => {
        const { look } = mount();

        look.place({ x: 100.26, y: 200.74 }, -0.0004);

        expect(look.element.style.transform).toBe(
            'translate(72.3px, 164.7px) rotate(-0.000rad)',
        );
    });
});

describe('his eyes', () => {
    const glance = (look: Look): (string | null)[] =>
        pupils(look).map((pupil) => pupil.getAttribute('transform'));

    it('rest until he is placed and told where to look', () => {
        const { look } = mount();

        look.lookAt({ x: 500, y: 300 });
        expect(glance(look)).toEqual([null, null]);

        const other = mount().look;
        other.place({ x: 300, y: 665 }, 0);
        expect(glance(other)).toEqual([null, null]);
    });

    it('move 3 units towards the pointer, from a little above his centre', () => {
        const { look } = mount();
        look.place({ x: 300, y: 665 }, 0);

        look.lookAt({ x: 600, y: 661 });
        expect(glance(look)).toEqual([
            'translate(3.0 0.0)',
            'translate(3.0 0.0)',
        ]);

        look.lookAt({ x: 300, y: 0 });
        expect(glance(look)).toEqual([
            'translate(0.0 -3.0)',
            'translate(0.0 -3.0)',
        ]);

        look.lookAt({ x: 300, y: 1000 });
        expect(glance(look)).toEqual([
            'translate(0.0 3.0)',
            'translate(0.0 3.0)',
        ]);
    });

    it('go diagonally by the same distance', () => {
        const { look } = mount();
        look.place({ x: 300, y: 665 }, 0);

        look.lookAt({ x: 400, y: 761 });

        expect(glance(look)[0]).toBe('translate(2.1 2.1)');
    });

    it('turn the other way when he faces left, since the art is flipped', () => {
        const { look } = mount();
        look.place({ x: 300, y: 665 }, 0);
        look.lookAt({ x: 600, y: 661 });

        look.show({ ...calm, facing: 'left' });

        expect(glance(look)[0]).toBe('translate(-3.0 0.0)');

        look.show({ ...calm, facing: 'right' });
        expect(glance(look)[0]).toBe('translate(3.0 0.0)');
    });

    it('follow him when he moves, and the pointer when it does', () => {
        const { look } = mount();
        look.lookAt({ x: 600, y: 661 });

        look.place({ x: 300, y: 665 }, 0);
        expect(glance(look)[0]).toBe('translate(3.0 0.0)');

        look.place({ x: 900, y: 665 }, 0);
        expect(glance(look)[0]).toBe('translate(-3.0 0.0)');
    });

    it('do not blow up when the pointer is on the spot he looks from', () => {
        const { look } = mount();
        look.place({ x: 300, y: 665 }, 0);

        look.lookAt({ x: 300, y: 661 });

        expect(glance(look)[0]).toBe('translate(0.0 0.0)');
    });

    it('rest again when the pointer is gone', () => {
        const { look } = mount();
        look.place({ x: 300, y: 665 }, 0);
        look.lookAt({ x: 600, y: 661 });

        look.lookAt(undefined);

        expect(glance(look)).toEqual([null, null]);
    });
});

describe('his place in the background', () => {
    it('is behind the content, and in front of it anywhere else', () => {
        const { look } = mount();
        expect(look.element.dataset.plane).toBe('front');

        look.show({ ...calm, behind: true });
        expect(look.element.dataset.plane).toBe('back');
        look.show(calm);
        expect(look.element.dataset.plane).toBe('front');
    });

    it('makes him smaller, or bigger, around his centre', () => {
        const { look } = mount();

        look.place({ x: 300, y: 665 }, 0, 0.45);
        expect(look.element.style.transform).toBe(
            'translate(272.0px, 629.0px) rotate(0.000rad) scale(0.450)',
        );
        look.place({ x: 300, y: 665 }, 0, 1.5);
        expect(look.element.style.transform).toBe(
            'translate(272.0px, 629.0px) rotate(0.000rad) scale(1.500)',
        );
        look.place({ x: 300, y: 665 }, 0, 1);
        expect(look.element.style.transform).toBe(
            'translate(272.0px, 629.0px) rotate(0.000rad)',
        );
    });
});

describe('the pointer on him', () => {
    it('is on him when it is on the picture or any part of it', () => {
        const { look } = mount();
        const part = look.element.querySelector('.head');

        expect(look.contains(look.element)).toBe(true);
        expect(look.contains(part)).toBe(true);
    });

    it('is not on him anywhere else', () => {
        const { look, host } = mount();

        expect(look.contains(host)).toBe(false);
        expect(look.contains(document.body)).toBe(false);
        expect(look.contains(null)).toBe(false);
        expect(look.contains(window)).toBe(false);
    });
});

describe('removing him', () => {
    it('takes the picture out of the page', () => {
        const { look, host } = mount();

        look.remove();

        expect(host.children).toHaveLength(0);
    });
});

describe('his arms and legs as he climbs', () => {
    const at = (x: number, y: number): { x: number; y: number } => ({ x, y });
    const drawn = (
        hands: NonNullable<Appearance['limbs']>['hands'],
        facing: Appearance['facing'] = 'right',
    ): string[] => {
        const { look } = mount();
        look.show({
            ...calm,
            pose: 'climb',
            facing,
            limbs: { hands, feet: [at(-8, 31), at(10, 26)] },
        });
        return ['.climb-l', '.climb-r'].flatMap((limb) => [
            ...['.sleeve', '.leg'].map(
                (part) =>
                    look.element
                        .querySelector(`${limb} ${part}`)
                        ?.getAttribute('d') ?? '',
            ),
            ...['cx', 'cy'].map(
                (name) =>
                    look.element
                        .querySelector(`${limb} circle`)
                        ?.getAttribute(name) ?? '',
            ),
        ]);
    };

    it('reach where he puts them, bent outwards as they are short, both ways he faces', () => {
        expect({
            apart: drawn([at(-24, -20), at(17, -44)]),
            left: drawn([at(-24, -20), at(17, -44)], 'left'),
            // As low as his shoulders, and lower.
            level: drawn([at(-30, 7), at(30, 7)]),
            low: drawn([at(-26, 24), at(22, 30)]),
            // Further than his arms are long, and right at his shoulders.
            far: drawn([at(-30, -60), at(20, -70)]),
            none: drawn([at(-15, 7), at(15, 7)]),
        }).toMatchSnapshot();
    });

    it('stay as they were without a word of them', () => {
        const { look } = mount();
        const sleeve = look.element.querySelector('.climb-l .sleeve');
        const before = sleeve?.getAttribute('d');
        look.show({ ...calm, pose: 'climb' });
        expect(sleeve?.getAttribute('d')).toBe(before);
    });
});
