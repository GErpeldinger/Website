<?php

declare(strict_types=1);

use App\Page\Controller\LegalController;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\DomCrawler\Crawler;

pest()->extend(WebTestCase::class);

covers(LegalController::class);

// The client comes in as mixed: PHPStan can't see that Pest binds each test to the WebTestCase.
function legalPage(mixed $client, string $locale): Crawler
{
    assert($client instanceof KernelBrowser);

    return $client->request('GET', "/{$locale}/legal");
}

it('has a title of its own and one heading, in each language', function (string $locale, string $title): void {
    $page = legalPage(static::createClient(), $locale);

    expect($page->filter('html')->attr('lang'))->toBe($locale)
        ->and($page->filter('title')->text())->toBe("{$title} – Guillaume Erpeldinger")
        ->and($page->filter('h1')->count())->toBe(1)
        ->and($page->filter('h1')->text())->toBe($title)
        ->and($page->filter('meta[property="og:title"]')->attr('content'))->toBe($title)
        ->and($page->filter('meta[name="description"]')->attr('content'))->toContain('Guillaume Erpeldinger')
        ->and($page->filter('meta[property="og:url"]')->attr('content'))->toBe("http://localhost/{$locale}/legal")
        ->and($page->filter('link[hreflang="en"]')->attr('href'))->toBe('http://localhost/en/legal')
        ->and($page->filter('link[hreflang="x-default"]')->attr('href'))->toBe('http://localhost/fr/legal');
})->with([
    'fr' => ['fr', 'Mentions légales'],
    'en' => ['en', 'Legal notice'],
]);

it('names the publisher and the host, and says what is kept', function (string $locale, array $facts): void {
    // The numbers never wrap: their spaces are no-break ones.
    $text = str_replace("\u{A0}", ' ', legalPage(static::createClient(), $locale)->filter('main')->text());

    foreach (['Guillaume Erpeldinger', 'OVH SAS', '2 rue Kellermann, 59100 Roubaix', 'CNIL', ...$facts] as $fact) {
        expect($text)->toContain($fact);
    }
})->with([
    'fr' => ['fr', ['directeur de la publication', '09 72 10 10 07', 'adresse IP', 'quelques minutes', 'votre système', 'Tous droits réservés']],
    'en' => ['en', ['publication director', '+33 9 72 10 10 07', 'IP address', 'a few minutes', 'your system', 'All rights reserved']],
]);

it('leads back to the home page, and is one link away from it', function (string $locale): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();

    expect(legalPage($client, $locale)->filter("main a[href=\"/{$locale}/\"]")->count())->toBe(1)
        ->and($client->request('GET', "/{$locale}/")->filter("main nav a[href=\"/{$locale}/legal\"]")->count())->toBe(1);
})->with(['fr', 'en']);

it('leads first to the form to write to the owner, and says what becomes of a message', function (string $locale, string $kept): void {
    $page = legalPage(static::createClient(), $locale);

    expect($page->filter('main p > a')->first()->attr('href'))->toBe("/{$locale}/contact")
        ->and($page->filter('main')->text())->toContain($kept);
})->with([
    'fr' => ['fr', 'Le sujet, votre message, votre adresse e-mail et votre nom me sont envoyés par e-mail et restent dans ma boîte de réception, pas sur le serveur'],
    'en' => ['en', 'The subject, your message, your email address and your name are sent to me by email and stay in my mailbox, not on the server'],
]);

it('has no game, and asks another site for nothing', function (): void {
    $page = legalPage(static::createClient(), 'en');
    $loaded = $page->filter('[src], link[rel="stylesheet"], link[rel="icon"]')
        ->each(static fn (Crawler $node): string => (string) ($node->attr('src') ?? $node->attr('href')));

    expect($page->filter('[data-controller="game"], [data-physics], .dock')->count())->toBe(0)
        ->and($loaded)->not->toBeEmpty()
        ->and(array_filter($loaded, static fn (string $url): bool => ! str_starts_with($url, '/')))->toBe([]);
});

it('answers 404 for a language the site does not have', function (): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    legalPage($client, 'de');

    expect($client->getResponse()->getStatusCode())->toBe(404);
});
