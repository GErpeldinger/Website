<?php

declare(strict_types=1);

use App\Contact\Controller\SentController;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

pest()->extend(WebTestCase::class);

covers(SentController::class);

it('says that the message left, with a word of the monkey', function (string $locale, string $title, string $line): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    $page = $client->request('GET', "/{$locale}/contact/sent");

    expect($client->getResponse()->getStatusCode())->toBe(200)
        ->and($page->filter('h1')->text())->toBe($title)
        ->and($page->filter('main')->text())->toContain($line)
        ->and($page->filter('main svg.monkey')->count())->toBe(1)
        ->and($page->filter('meta[name="robots"]')->attr('content'))->toBe('noindex')
        ->and($page->filter("main a[href=\"/{$locale}/\"]")->count())->toBe(1);
})->with([
    'fr' => ['fr', 'Message envoyé', 'J’ai plié l’avion moi-même.'],
    'en' => ['en', 'Message sent', 'I folded the plane myself.'],
]);

it('answers 404 for a language the site does not have', function (): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    $client->request('GET', '/de/contact/sent');

    expect($client->getResponse()->getStatusCode())->toBe(404);
});
