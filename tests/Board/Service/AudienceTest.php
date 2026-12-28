<?php

declare(strict_types=1);

use App\Board\Service\Audience;
use App\Board\Service\Hub;
use Psr\Log\NullLogger;
use Symfony\Component\Cache\Adapter\ArrayAdapter;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\ErrorHandler\BufferingLogger;

covers(Audience::class);

it('tells every visitor how many they are, once each time it changes', function (): void {
    $memory = new ArrayAdapter();
    $heard = [];
    $hub = new Hub(new NullLogger(), static function (string $topic, string $data) use (&$heard): void {
        $heard[] = [$topic, $data];
    });

    foreach ([3, 3, 5, 0] as $followers) {
        // Another worker each time: only the memory is shared.
        $audience = new Audience(hubMetrics("mercure_subscribers_connected {$followers}"), $hub, $memory, new NullLogger());
        $audience->refresh();
        expect($audience->online())->toBe($followers);
    }

    expect($heard)->toBe([['board', '{"online":3}'], ['board', '{"online":5}'], ['board', '{"online":0}']]);
});

it('does not know before the first look', function (): void {
    expect(audience(new ArrayAdapter())->online())->toBeNull();
});

it('says that it no longer knows, once, on the page and in the log', function (): void {
    $memory = new ArrayAdapter();
    $heard = [];
    $log = new BufferingLogger();
    $hub = new Hub($log, static function (string $topic, string $data) use (&$heard): void {
        $heard[] = $data;
    });
    new Audience(hubMetrics('mercure_subscribers_connected 3'), $hub, $memory, $log)->refresh();
    expect($log->cleanLogs())->toBe([]);

    $lost = new Audience(hubMetrics(''), $hub, $memory, $log);
    $lost->refresh();
    $lost->refresh();

    expect($heard)->toBe(['{"online":3}', '{"online":null}'])
        ->and($lost->online())->toBeNull()
        ->and($log->cleanLogs())->toBe([['error', 'The visitors online could not be counted.', []]]);
});

it('says so in the log, once, when it never knew', function (): void {
    $log = new BufferingLogger();
    $audience = new Audience(hubMetrics(''), new Hub($log), new ArrayAdapter(), $log);
    $audience->refresh();
    $audience->refresh();

    expect($log->cleanLogs())->toBe([['error', 'The visitors online could not be counted.', []]]);
});

it('forgets a number that nothing renews', function (): void {
    $clock = new MockClock();
    $audience = audience(new ArrayAdapter(clock: $clock), 3);
    $audience->refresh();
    $clock->sleep(9.5);
    expect($audience->online())->toBe(3);

    $audience->refresh();
    $clock->sleep(9.5);
    expect($audience->online())->toBe(3);

    $clock->sleep(1);
    expect($audience->online())->toBeNull();
});
