import { expect, test, type Page } from '@playwright/test';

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
