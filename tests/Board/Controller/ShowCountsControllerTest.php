<?php

declare(strict_types=1);

use App\Board\Controller\ShowCountsController;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

pest()->extend(WebTestCase::class);

covers(ShowCountsController::class);

it('gives the totals and the visitors online as JSON', function (?int $online, string $written): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    $counters = counters(static::getContainer());
    $counters->add([
        'bombs' => 12,
    ]);
    $audience = followers(static::getContainer(), $online ?? 0);
    if ($online !== null) {
        $audience->refresh();
    }

    $client->request('GET', '/counts');

    expect($client->getResponse()->getStatusCode())->toBe(200)
        ->and($client->getResponse()->getContent())->toBe('{"bombs":12,"tornadoes":0,"throws":0,"repairs":0,"online":' . $written . '}');
})->with([
    'known' => [3, '3'],
    'not known' => [null, 'null'],
]);
