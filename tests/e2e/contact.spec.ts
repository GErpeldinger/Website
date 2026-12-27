import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { contacts, homes, legals, sents } from './pages.ts';

// The contact form is plain HTML: everything here runs without the page's script but the last test.
// The stack's mail server (config/tools/compose.mailer.yaml) keeps what is sent. The site takes five
// messages an hour from an address, so few of these tests send one.

const text = 'Bonjour.\nUne autre ligne.';

async function fill(page: Page): Promise<void> {
    await page.getByLabel('Sujet').fill('Une question');
    await page.getByLabel('Votre message').fill(text);
    await page.getByLabel('Votre adresse e-mail').fill('visitor@example.org');
    await page.getByLabel('Votre nom').fill('Ada');
}

// Sooner, the site takes the visitor for a robot.
async function takeTime(page: Page): Promise<void> {
    await page.waitForTimeout(3500);
}

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false });

    for (const [i, path] of contacts.entries()) {
        test(`${path} is reached from the legal page, and left`, async ({
            page,
        }) => {
            const home = homes[i] ?? '';
            await page.goto(legals[i] ?? '');
            await page.locator(`main a[href="${path}"]`).click();
            await expect(page).toHaveURL(path);
            await page.locator(`main a[href="${home}"]`).click();
            await expect(page).toHaveURL(home);
        });
    }

    test('a message is written and sent with the keyboard alone', async ({
        page,
    }) => {
        await page.goto(contacts[0]);
        await page.getByRole('link', { name: 'Retour' }).focus();
        // The order of the fields, and no stop on the hidden one.
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Sujet')).toBeFocused();
        await page.keyboard.type('Une question');
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Votre message')).toBeFocused();
        await page.keyboard.type('Bonjour.');
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Votre adresse e-mail')).toBeFocused();
        await page.keyboard.type('visitor@example.org');
        await page.keyboard.press('Tab');
        await expect(page.getByLabel('Votre nom')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(
            page.getByRole('button', { name: 'Envoyer' }),
        ).toBeFocused();
        await takeTime(page);
        await page.keyboard.press('Enter');

        await expect(page).toHaveURL(sents[0]);
        await expect(
            page.getByRole('heading', { name: 'Message envoyé' }),
        ).toBeVisible();
        await expect(page.locator('.monkey')).toBeVisible();
        // Reloading asks nothing and sends nothing: the page answers a GET.
        await page.reload();
        await expect(page).toHaveURL(sents[0]);
    });

    test('the first mistake has the focus, and the text is still there', async ({
        page,
    }) => {
        await page.goto(contacts[0]);
        await fill(page);
        await page.getByLabel('Votre adresse e-mail').fill('visitor@');
        await takeTime(page);
        await page.getByRole('button', { name: 'Envoyer' }).click();

        const email = page.getByLabel('Votre adresse e-mail');
        await expect(email).toBeFocused();
        await expect(email).toHaveValue('visitor@');
        await expect(email).toHaveAccessibleDescription(
            /adresse e-mail complète/,
        );
        await expect(page.getByLabel('Votre message')).toHaveValue(text);
        await expect(page.getByLabel('Sujet')).toHaveValue('Une question');
        await expect(page.getByLabel('Votre nom')).toHaveValue('Ada');
    });

    test('a visitor who is too quick is told so, there where he looks', async ({
        page,
    }) => {
        await page.goto(contacts[0]);
        await fill(page);
        await page.getByRole('button', { name: 'Envoyer' }).click();

        const alert = page.getByRole('alert');
        await expect(alert).toContainText('pris pour un robot');
        await expect(alert).toBeFocused();
        await expect(page.getByLabel('Votre message')).toHaveValue(text);
        await takeTime(page);
        await page.getByRole('button', { name: 'Envoyer' }).click();
        await expect(page).toHaveURL(sents[0]);
    });

    test('nobody sees the field for robots, nor hears it', async ({ page }) => {
        await page.goto(contacts[0]);
        await expect(page.locator('.contact-trap')).toBeHidden();
        await expect(page.getByRole('textbox')).toHaveCount(4);
    });
});

for (const width of [320, 1280]) {
    test(`the form with every mistake fits ${String(width)} px and has no axe violation`, async ({
        page,
        context,
    }) => {
        await page.setViewportSize({ width, height: 640 });
        await page.goto(contacts[1]);
        await page.getByRole('button', { name: 'Send' }).click();
        await expect(page.getByRole('alert')).toBeVisible();

        const outside = await page.evaluate(() =>
            [...document.querySelectorAll('main, main *')]
                .filter((element) => {
                    const { left, right } = element.getBoundingClientRect();
                    return left < 0 || right > window.innerWidth;
                })
                .map((element) => element.className),
        );
        expect(outside).toEqual([]);
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations).toEqual([]);
        expect(await context.cookies()).toEqual([]);
    });
}
