<?php

declare(strict_types=1);

use App\Board\CounterRepository;
use App\Controller\ShowCountsController;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\DependencyInjection\ContainerInterface;

pest()->extend(WebTestCase::class);

covers(ShowCountsController::class);

it('gives the totals as JSON', function (): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    /** @var ContainerInterface $container */
    $container = static::getContainer();
    $counters = new CounterRepository(':memory:');
    $container->set(CounterRepository::class, $counters);
    $counters->add([
        'bombs' => 12,
    ]);
    $client->request('GET', '/counts');

    expect($client->getResponse()->getStatusCode())->toBe(200)
        ->and($client->getResponse()->getContent())->toBe('{"bombs":12,"tornadoes":0,"throws":0,"repairs":0}');
});
