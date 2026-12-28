<?php

declare(strict_types=1);

use App\Board\Controller\RefreshAudienceController;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

pest()->extend(WebTestCase::class);

covers(RefreshAudienceController::class);

it('counts the visitors again, and has nothing to say', function (): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    $audience = followers(static::getContainer(), 4);
    $client->request('GET', '/online');

    expect($client->getResponse()->getStatusCode())->toBe(204)
        ->and($client->getResponse()->getContent())->toBe('')
        ->and($audience->online())->toBe(4);
});
