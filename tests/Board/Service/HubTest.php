<?php

declare(strict_types=1);

use App\Board\Service\Hub;
use Symfony\Component\ErrorHandler\BufferingLogger;

covers(Hub::class);

it('publishes the data as JSON, on the topic', function (): void {
    $published = [];
    $log = new BufferingLogger();
    $mercure = static function (string $topic, string $data) use (&$published): void {
        $published[] = [$topic, $data];
    };

    new Hub($log, $mercure)->publish('board', [
        'bombs' => 3,
    ]);

    expect($published)->toBe([['board', '{"bombs":3}']])
        ->and($log->cleanLogs())->toBe([]);
});

it('goes on without a hub, as in the console', function (): void {
    $log = new BufferingLogger();

    new Hub($log)->publish('board', []);

    expect($log->cleanLogs())->toBe([]);
});

it('logs a publication that fails, and goes on', function (): void {
    $log = new BufferingLogger();

    new Hub($log, static fn (): never => throw new RuntimeException('No hub is configured.'))->publish('board', []);

    /** @var list<array{string, string, array<string, mixed>}> $lines */
    $lines = $log->cleanLogs();
    expect($lines)->toHaveCount(1)
        ->and($lines[0][0])->toBe('error')
        ->and($lines[0][1])->toContain('{reason}')
        ->and($lines[0][2]['reason'])->toBe('No hub is configured.')
        ->and($lines[0][2]['exception'])->toBeInstanceOf(RuntimeException::class);
});
