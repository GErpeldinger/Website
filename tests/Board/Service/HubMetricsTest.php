<?php

declare(strict_types=1);

use App\Board\Service\HubMetrics;

covers(HubMetrics::class);

it('reads how many streams the hub has open, whatever else the server measures', function (): void {
    expect(hubMetrics(<<<'TXT'
        # TYPE mercure_hub_subscribers_connected gauge
        mercure_hub_subscribers_connected{hub="default"} 7
        # TYPE mercure_subscribers_connected gauge
        mercure_subscribers_connected 12
        # TYPE mercure_subscribers_total counter
        mercure_subscribers_total 35
        TXT)->followers())->toBe(12);
});

it('knows nobody is there', function (): void {
    expect(hubMetrics('mercure_subscribers_connected 0')->followers())->toBe(0);
});

it('has no number, rather than a false one, without the measure', function (string $metrics): void {
    expect(hubMetrics($metrics)->followers())->toBeNull();
})->with([
    'another measure' => 'mercure_subscribers_total 35',
    'one whose name it ends' => 'other_mercure_subscribers_connected 35',
    'not a whole number' => 'mercure_subscribers_connected 1e+06',
    'nothing' => '',
]);

it('has no number, and no warning, when the server does not answer', function (): void {
    expect(new HubMetrics('/nowhere/metrics')->followers())->toBeNull();
});

it('does not hold a PHP thread for a server that says nothing', function (): void {
    $silent = stream_socket_server('tcp://127.0.0.1:0');
    assert($silent !== false);
    $start = microtime(true);
    $followers = new HubMetrics('http://' . stream_socket_get_name($silent, false) . '/metrics')->followers();

    expect($followers)->toBeNull()
        ->and(microtime(true) - $start)->toBeGreaterThan(0.9)->toBeLessThan(1.9);
});
