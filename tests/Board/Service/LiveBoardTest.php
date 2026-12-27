<?php

declare(strict_types=1);

use App\Board\Exception\CountersUnavailable;
use App\Board\Repository\CounterRepository;
use App\Board\Service\Hub;
use App\Board\Service\LiveBoard;
use Doctrine\DBAL\Connection;
use Psr\Log\NullLogger;
use Symfony\Component\ErrorHandler\BufferingLogger;

covers(LiveBoard::class);

function board(Connection $database, ?Closure $mercure = null): LiveBoard
{
    return new LiveBoard(new CounterRepository($database), new Hub(new NullLogger(), $mercure ?? 'mercure_publish'), new NullLogger());
}

it('tells every visitor the totals of what one did', function (): void {
    $heard = [];
    $board = board(database(), static function (string $topic, string $data) use (&$heard): void {
        $heard[] = [$topic, $data];
    });
    $board->count([
        'bombs' => 2,
    ]);
    $totals = $board->count([
        'bombs' => 1,
        'throws' => 1,
    ]);

    expect($heard)->toBe([
        ['board', '{"bombs":2,"tornadoes":0,"throws":0,"repairs":0}'],
        ['board', '{"bombs":3,"tornadoes":0,"throws":1,"repairs":0}'],
    ])->and($board->totals())->toBe($totals);
});

it('has no total to show, and says so in the log, when the storage is out of reach', function (): void {
    $log = new BufferingLogger();
    $board = new LiveBoard(new CounterRepository(emptyDatabase('/nowhere/app.sqlite')), new Hub($log), $log);

    $totals = $board->totals();
    /** @var list<array{string, string, array<string, mixed>}> $lines */
    $lines = $log->cleanLogs();

    expect($totals)->toBe([])
        ->and($lines)->toHaveCount(1)
        ->and($lines[0][0])->toBe('error')
        ->and($lines[0][1])->toContain('{reason}')
        ->and($lines[0][2]['reason'])->toContain('unable to open database file')
        ->and($lines[0][2]['exception'])->toBeInstanceOf(CountersUnavailable::class);
});

it('fails to count, rather than lose it silently, when the storage is out of reach', function (): void {
    board(emptyDatabase('/nowhere/app.sqlite'))->count([
        'bombs' => 1,
    ]);
})->throws(CountersUnavailable::class);
