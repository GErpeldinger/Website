import { expect, test, type Page } from '@playwright/test';

// What runs on him while he smokes (blocks/monkey/moves.css): every animation is work for each frame, seen
// or not. The page of a message sent has him with no script to move him.

const idle = ['monkey-blink', 'monkey-breath', 'monkey-shift'];
const smoking = ['smoke', 'sit', 'perch'];

// The names of what runs on him in a pose.
const running = (page: Page, pose: string): Promise<string[]> =>
    page.locator('svg.monkey').evaluate((monkey, name) => {
        monkey.setAttribute('data-pose', name);
        return monkey
            .getAnimations({ subtree: true })
            .flatMap((move) =>
                move instanceof CSSAnimation ? [move.animationName] : [],
            );
    }, pose);

test.describe('what runs on him as he smokes', () => {
    test.beforeEach(async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.goto('/fr/contact/sent');
    });

    test('he breathes, shifts and blinks at rest', async ({ page }) => {
        expect(await running(page, 'stand')).toEqual(
            expect.arrayContaining(idle),
        );
    });

    for (const pose of smoking) {
        test(`not while he smokes in "${pose}"`, async ({ page }) => {
            const seen = await running(page, pose);

            expect(seen).toContain('monkey-smoke-exhale');
            expect(seen.filter((name) => idle.includes(name))).toEqual([]);
        });
    }

    test('he breathes with his hands full', async ({ page }) => {
        await page.locator('svg.monkey').evaluate((monkey) => {
            monkey.setAttribute('data-busy', 'true');
        });

        expect(await running(page, 'sit')).toEqual(
            expect.arrayContaining(idle),
        );
    });

    test('a knock under him still shakes him', async ({ page }) => {
        await page.locator('svg.monkey').evaluate((monkey) => {
            monkey.setAttribute('data-mood', 'scared');
        });

        expect(await running(page, 'perch')).toContain('monkey-wobble');
    });
});
