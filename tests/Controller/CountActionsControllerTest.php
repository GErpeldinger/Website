<?php

declare(strict_types=1);

use App\Board\CounterRepository;
use App\Controller\CountActionsController;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\DependencyInjection\ContainerInterface;
use Symfony\Component\HttpFoundation\Response;

pest()->extend(WebTestCase::class);

covers(CountActionsController::class);

/**
 * One report of a page. Several from one client see one database and one limiter, which both live in
 * the kernel's memory: it is not rebooted between them.
 *
 * @param mixed                 $client PHPStan can't see that Pest binds each test to the WebTestCase
 * @param array<string, string> $server
 */
function report(mixed $client, string $body, array $server = [
    'HTTP_ORIGIN' => 'http://localhost',
]): Response
{
    assert($client instanceof KernelBrowser);
    $client->disableReboot();
    $client->request('POST', '/counts', server: $server, content: $body);

    return $client->getResponse();
}

it('adds what a visitor did and answers with the totals', function (): void {
    $client = static::createClient();
    report($client, '{"bombs":2,"throws":1}');
    $response = report($client, '{"bombs":1,"repairs":1}');

    expect($response->getStatusCode())->toBe(200)
        ->and($response->getContent())->toBe('{"bombs":3,"tornadoes":0,"throws":1,"repairs":1}');
});

it('counts at most 20 of each action in a request, and never fewer than none', function (): void {
    $client = static::createClient();

    expect(report($client, '{"bombs":20,"tornadoes":21,"throws":5000,"repairs":-3}')->getContent())
        ->toBe('{"bombs":20,"tornadoes":20,"throws":20,"repairs":0}');
});

it('refuses what is not a report of actions', function (string $body): void {
    expect(report(static::createClient(), $body)->getStatusCode())->toBe(400);
})->with([
    'nothing' => [''],
    'no action' => ['{"bombs":0}'],
    'another action' => ['{"fireworks":3}'],
    'not JSON' => ['bombs'],
    'not an object' => ['3'],
    'not a number' => ['{"bombs":"many"}'],
    'a list' => ['{"bombs":[1]}'],
]);

it('refuses another site, and a request that does not say where it is from', function (?string $origin): void {
    $client = static::createClient();
    /** @var ContainerInterface $container */
    $container = static::getContainer();
    $counters = new CounterRepository(':memory:');
    $container->set(CounterRepository::class, $counters);
    $response = report($client, '{"bombs":1}', $origin === null ? [] : [
        'HTTP_ORIGIN' => $origin,
    ]);

    expect($response->getStatusCode())->toBe(403)
        ->and($counters->totals()['bombs'])->toBe(0);
})->with([
    'another site' => ['https://example.com'],
    'another scheme' => ['https://localhost'],
    'another port' => ['http://localhost:8080'],
    'an opaque origin' => ['null'],
    'no origin' => [null],
]);

it('takes 60 requests a minute from an address, and goes on for the others', function (): void {
    $client = static::createClient();
    $statuses = array_map(static fn (): int => report($client, '{"throws":1}')->getStatusCode(), range(1, 61));
    $forged = report($client, '{"throws":1}', [
        'HTTP_ORIGIN' => 'http://localhost',
        'HTTP_X_FORWARDED_FOR' => '203.0.113.9',
    ]);
    $other = report($client, '{"throws":1}', [
        'HTTP_ORIGIN' => 'http://localhost',
        'REMOTE_ADDR' => '203.0.113.9',
    ]);

    expect(array_unique(array_slice($statuses, 0, 60)))->toBe([200])
        ->and($statuses[60])->toBe(429)
        ->and($forged->getStatusCode())->toBe(429)
        ->and($other->getStatusCode())->toBe(200)
        ->and($other->getContent())->toContain('"throws":61');
});
