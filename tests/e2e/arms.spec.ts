import { expect, test, type Page } from '@playwright/test';
import { open, withoutPictures } from './pages.ts';

// The stylesheet bends his arms (blocks/monkey/arms.css): a pose says where a palm goes, and only a browser
// works out whether the hand is drawn there. The page of a message sent has him with no script.

const poses = [
    'stand',
    'smoke',
    'talk',
    'light',
    'transform',
    'flick',
    'frame',
    'dust',
    'bow',
    'kick',
    'impatient',
    'swat',
    'gaze',
    'whistle',
    'slip',
    'perch',
    'play',
    'carry',
    'tumble',
    'fly',
    'hang',
    'sit',
    'climb',
    'pullup',
    'shin',
];

interface Palm {
    arm: string;
    said: [number, number];
    drawn: [number, number];
}

// Of each arm: where its palm is said to be and where its hand is drawn, both from his middle line on that
// side and down the art. An arm is there twice, behind his head and in front of it, and shows one hand.
const palms = (
    page: Page,
    pose: string,
    held?: readonly [number, number],
): Promise<Palm[]> =>
    page.locator('svg.monkey').evaluate(
        (monkey, { pose: name, held: at }) => {
            monkey.setAttribute('data-pose', name);
            return ['.arm-l', '.arm-r'].flatMap((side) => {
                const arms = [...monkey.querySelectorAll<SVGGElement>(side)];
                for (const { style } of at ? arms : []) {
                    style.setProperty('--limb-out', String(at?.[0]));
                    style.setProperty('--limb-y', String(at?.[1]));
                }
                return arms.flatMap((arm) => {
                    const hand = [
                        ...arm.querySelectorAll<SVGGElement>('.hand'),
                    ].find((each) => each.getBoundingClientRect().width > 0);
                    const drawn = hand?.getScreenCTM();
                    const art = (
                        arm.parentElement as SVGGElement | null
                    )?.getScreenCTM();
                    if (!drawn || !art) {
                        return [];
                    }
                    const { x, y } = new DOMPoint(0, 0)
                        .matrixTransform(drawn)
                        .matrixTransform(art.inverse());
                    const style = getComputedStyle(arm);
                    return {
                        arm: side,
                        said: ['--limb-out', '--limb-y'].map((value) =>
                            Number(style.getPropertyValue(value)),
                        ) as [number, number],
                        drawn: [side === '.arm-l' ? 28 - x : x - 28, y] as [
                            number,
                            number,
                        ],
                    };
                });
            });
        },
        { pose, held },
    );

// The hands drawn over his head whose arm is hidden behind it, a fist cut off at the cuff: now, or at some
// times of his movement.
const severed = (monkey: Element, times: number[] = []): string[] => {
    const isDrawn = (part: Element): boolean =>
        part.getBoundingClientRect().width > 0;
    const look = (when: string): string[] =>
        ['.arm-l', '.arm-r'].flatMap((side) => {
            const [arm] = monkey.querySelectorAll(`.front > ${side} > .upper`);
            // The middle of his palm, and his wrist. A lock may cover his wrist alone, as his arm comes out
            // from behind his hair.
            const ends = [
                ...(arm?.querySelectorAll<SVGGElement>('.hand, .band') ?? []),
            ].filter(isDrawn);
            const isOverHead = [
                ...monkey.querySelectorAll<SVGGeometryElement>(
                    '.head :is(.fur, .hair, .face, .ear > path)',
                ),
            ].some((shape) => {
                const drawn = shape.getScreenCTM();
                // He turns flat for a moment as he changes.
                if (
                    !drawn ||
                    Math.abs(drawn.a * drawn.d - drawn.b * drawn.c) < 1e-6
                ) {
                    return false;
                }
                return ends.some(
                    (end) =>
                        !(end.matches('.band') && shape.matches('.hair')) &&
                        shape.isPointInFill(
                            new DOMPoint(0, 0)
                                .matrixTransform(
                                    end.getScreenCTM() ?? undefined,
                                )
                                .matrixTransform(drawn.inverse()),
                        ),
                );
            });
            const isWhole = ['.cuff', '.mid', '.joint', '.sleeve'].every(
                (part) =>
                    [...(arm?.querySelectorAll(part) ?? [])].some(isDrawn),
            );
            return isOverHead && !isWhole ? [`${side} ${when}`] : [];
        });
    if (times.length === 0) {
        return look('now');
    }
    const moves = monkey.getAnimations({ subtree: true });
    return times.flatMap((time) => {
        for (const move of moves) {
            move.pause();
            move.currentTime = time;
        }
        return look(`at ${String(time)} ms`);
    });
};

test.describe('his arms', () => {
    test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/fr/contact/sent');
    });

    for (const pose of poses) {
        test(`his palms are where "${pose}" says`, async ({ page }) => {
            const seen = await palms(page, pose);

            expect(seen).toHaveLength(2);
            for (const { arm, said, drawn } of seen) {
                const [out, y] = drawn;
                expect(
                    Math.hypot(out - said[0], y - said[1]),
                    arm,
                ).toBeLessThan(0.5);
            }
        });
    }

    for (const pose of poses) {
        test(`no hand is over his head without its arm in "${pose}"`, async ({
            page,
        }) => {
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            await palms(page, pose);
            const times = Array.from({ length: 60 }, (_, at) => at * 100);

            expect(
                await page.locator('svg.monkey').evaluate(severed, times),
            ).toEqual([]);
        });
    }

    // What he climbs, and what the visitor pulls him from, are as near and as far as the page has them.
    for (const held of [
        [22, -6],
        [60, 10],
        [-20, 60],
        [16, 90],
        [2, -80],
    ] as const) {
        test(`they hold what is on the page, at ${held.join(', ')}`, async ({
            page,
        }) => {
            for (const { arm, drawn } of await palms(page, 'climb', held)) {
                expect(
                    Math.hypot(drawn[0] - held[0], drawn[1] - held[1]),
                    arm,
                ).toBeLessThan(0.5);
            }
        });
    }

    // Up a pipe his back is to us, and his arms are behind him wherever his hands are.
    for (const level of ['low', 'high', 'over']) {
        test(`both his hands are drawn up a pipe, "${level}"`, async ({
            page,
        }) => {
            await page.locator('svg.monkey').evaluate((him, at) => {
                for (const arm of him.querySelectorAll('.arm')) {
                    arm.setAttribute('data-level', at);
                }
            }, level);

            expect(await palms(page, 'shin', [22, 10])).toHaveLength(2);
        });
    }

    // The turns of his joints are written in moves.css: they are to give the palms they say.
    for (const pose of ['smoke', 'sit', 'perch']) {
        test(`his hand goes to his mouth and out as he smokes in "${pose}"`, async ({
            page,
        }) => {
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            const [, atRest] = await palms(page, pose);
            const rest = atRest?.said ?? ([0, 0] as const);
            for (const [part, out, y] of [
                [0.02, ...rest],
                [0.08, 22.5, 53],
                [0.12, 13.6, 41.8],
                [0.2, 13.6, 41.8],
                [0.31, 21, 43],
                [0.39, 28.6, 45],
                [0.5, 28.6, 43.6],
                [0.7, 13.6, 41.8],
                [0.8, 22.5, 53],
                [0.9, ...rest],
            ] as const) {
                await page.locator('svg.monkey').evaluate((him, time) => {
                    for (const move of him.getAnimations({ subtree: true })) {
                        move.pause();
                        move.currentTime = time;
                    }
                }, part * 6000);
                const [, right] = await palms(page, pose);

                expect(
                    Math.hypot(
                        (right?.drawn[0] ?? 0) - out,
                        (right?.drawn[1] ?? 0) - y,
                    ),
                    `at ${String(part)} of a puff`,
                ).toBeLessThan(0.5);
            }
        });
    }

    // One cigarette, in his mouth or in a hand that has nothing else, and none once lost or burnt: then no hand
    // is closed on one either.
    for (const [state, attributes, cigarettes] of [
        ['at ease', {}, 1],
        ['with his right hand on a piece', { 'data-busy': '' }, 1],
        ['once he has lost it', { 'data-cigarette': 'lost' }, 0],
        ['once burnt', { 'data-mood': 'burnt' }, 0],
    ] as const) {
        test(`he has ${String(cigarettes)} cigarette ${state}, whatever he does`, async ({
            page,
        }) => {
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            const given: Record<string, string> = attributes;
            const seen = await page.locator('svg.monkey').evaluate(
                (him, { names, given: all }) => {
                    for (const [name, value] of Object.entries(all)) {
                        him.setAttribute(name, value);
                    }
                    const isBusy = 'data-busy' in all;
                    for (const arm of him.querySelectorAll('.arm-r')) {
                        arm.toggleAttribute('data-hand', isBusy);
                    }
                    return names.flatMap((name) => {
                        him.setAttribute('data-pose', name);
                        const moves = him.getAnimations({ subtree: true });
                        return Array.from({ length: 24 }, (_, at) => {
                            for (const move of moves) {
                                move.pause();
                                move.currentTime = at * 250;
                            }
                            const drawn = [
                                ...him.querySelectorAll(
                                    all['data-cigarette'] === 'lost' ||
                                        all['data-mood'] === 'burnt'
                                        ? '.paper, .hold'
                                        : '.paper',
                                ),
                            ].filter(
                                (paper) =>
                                    paper.getBoundingClientRect().width > 0 &&
                                    getComputedStyle(paper).visibility ===
                                        'visible',
                            );
                            return `${name} at ${String(at * 250)} ms: ${String(drawn.length)}`;
                        });
                    });
                },
                // His back is to us up a pipe, and he is flat for a moment as he changes.
                {
                    names: poses.filter(
                        (pose) => pose !== 'shin' && pose !== 'transform',
                    ),
                    given,
                },
            );

            expect(
                seen.filter(
                    (each) => !each.endsWith(`: ${String(cigarettes)}`),
                ),
            ).toEqual([]);
        });
    }

    for (const [gait, stride] of [
        ['walk', 260],
        ['run', 320],
    ] as const) {
        test(`his hands never meet at a ${gait}`, async ({ page }) => {
            await page.emulateMedia({ reducedMotion: 'no-preference' });
            const monkey = page.locator('svg.monkey');
            await monkey.evaluate((him, name) => {
                him.setAttribute('data-walking', name);
            }, gait);
            for (const part of [0, 0.25, 0.5, 0.75]) {
                await palms(page, 'stand');
                await monkey.evaluate((him, time) => {
                    for (const move of him.getAnimations({ subtree: true })) {
                        move.pause();
                        move.currentTime = time;
                    }
                }, part * stride);
                const [left, right] = await palms(page, 'stand');

                // His hips are 20 wide: a hand on each side of them.
                expect(
                    (left?.drawn[0] ?? 0) + (right?.drawn[0] ?? 0),
                    `at ${String(part)} of a step`,
                ).toBeGreaterThan(25);
            }
        });
    }

    test('are taken by a mouse where they are drawn, and he is not beside himself', async ({
        page,
    }) => {
        await palms(page, 'tumble');
        const taken = await page.locator('svg.monkey').evaluate((monkey) => {
            const { left, top, width } = monkey.getBoundingClientRect();
            const px = width / 56;
            // His hands are out of his frame, whose top left corner is empty, as between his feet.
            return [
                [-5, 41],
                [28, 50],
                [1, 1],
                [28, 70],
            ].map(([x = 0, y = 0]) =>
                monkey.contains(
                    document.elementFromPoint(left + x * px, top + y * px),
                ),
            );
        });

        expect(taken).toEqual([true, true, false, false]);
    });
});

// Dropped on a letter of his name, he holds on to it, his hands over his face, and pulls himself up.
for (const [under, aside] of [
    [40, 0],
    [55, 12],
    [60, -12],
    [70, 0],
]) {
    test(`his hands have their arms as he climbs from ${String(under)} px under the top of a letter`, async ({
        page,
    }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await withoutPictures(page);
        await open(page, '/fr/');
        const monkey = page.locator('svg.monkey');
        const him = await monkey.locator('.hoodie').boundingBox();
        const letter = await page
            .locator('h1 [data-physics]')
            .filter({ hasText: /^m$/ })
            .boundingBox();
        if (!him || !letter) {
            throw new Error('Neither him nor the letter are drawn.');
        }
        await page.mouse.move(him.x + him.width / 2, him.y + him.height * 0.8);
        await page.mouse.down();
        await page.mouse.move(
            letter.x + letter.width / 2 + (aside ?? 0),
            letter.y + (under ?? 0),
            { steps: 20 },
        );
        await expect(monkey).toHaveAttribute('data-state', 'held');
        await page.waitForTimeout(500);
        // At each frame, in the page: near the top he is up before a look from outside.
        await page.evaluate(`window.severed = ${severed.toString()}`);
        await monkey.evaluate((element) => {
            const look = Reflect.get(window, 'severed') as typeof severed;
            const climb = { frames: 0, isOver: false, severed: [] as string[] };
            Object.assign(window, { climb });
            const watch = (): void => {
                if (
                    /climb|pullup/.test(element.getAttribute('data-pose') ?? '')
                ) {
                    climb.frames += 1;
                    climb.severed.push(...look(element));
                } else if (climb.frames > 0) {
                    climb.isOver = true;
                    return;
                }
                requestAnimationFrame(watch);
            };
            watch();
        });
        await page.mouse.up();

        const climb = (): Promise<{ isOver: boolean; severed: string[] }> =>
            page.evaluate(
                () =>
                    Reflect.get(window, 'climb') as {
                        isOver: boolean;
                        severed: string[];
                    },
            );
        await expect
            .poll(async () => (await climb()).isOver, { timeout: 15_000 })
            .toBe(true);
        expect((await climb()).severed).toEqual([]);
    });
}

// A letter thrown down, then brought home: at each frame where he has it, how far the nearer of his palms is
// from it, in px of a page where one of his own is 1.2.
test('his hand is on what he lifts, carries and throws', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await withoutPictures(page);
    await open(page, '/fr/');
    const letter = page.locator('h1 [data-physics]').nth(2);
    await letter.hover();
    await page.mouse.down();
    await page.mouse.move(1200, 600, { steps: 8 });
    await page.mouse.up();
    await expect(letter).toHaveAttribute('data-state', 'loose');

    const gaps = page.evaluate(
        () =>
            new Promise<number[]>((resolve) => {
                const seen: number[] = [];
                const look = (): void => {
                    // The letter may have knocked another piece down: whichever he has.
                    const pieces = [
                        ...document.querySelectorAll('[data-physics]'),
                    ].map((piece) => piece.getBoundingClientRect());
                    const palms = [
                        ...document.querySelectorAll<SVGGElement>(
                            '.monkey[data-pose="carry"] .arm[data-hand="moves"] .hand',
                        ),
                    ].filter((hand) => hand.getBoundingClientRect().width > 0);
                    const far = palms.flatMap((hand) => {
                        const { e, f } = hand.getScreenCTM() ?? new DOMMatrix();
                        return pieces.map(({ left, right, top, bottom }) =>
                            Math.hypot(
                                Math.max(left - e, 0, e - right),
                                Math.max(top - f, 0, f - bottom),
                            ),
                        );
                    });
                    if (far.length > 0) {
                        seen.push(Math.min(...far));
                    } else if (seen.length > 0) {
                        resolve(seen);
                        return;
                    }
                    requestAnimationFrame(look);
                };
                look();
            }),
    );
    await page.locator('[data-action="dock#rebuild"]').click();

    const seen = await gaps;
    expect(seen.length).toBeGreaterThan(3);
    expect(Math.max(...seen)).toBeLessThan(4);
});
