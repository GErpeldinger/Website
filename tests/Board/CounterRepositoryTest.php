<?php

declare(strict_types=1);

use App\Board\CounterRepository;

covers(CounterRepository::class);

/**
 * A database of its own for a test, on disk: two repositories on one file are two workers.
 *
 * @param Closure(string): void $test
 */
function onDisk(Closure $test): void
{
    $file = (string) tempnam(sys_get_temp_dir(), 'counts');
    try {
        $test($file);
    } finally {
        unlink($file);
    }
}

it('starts at zero on an empty volume', function (): void {
    onDisk(static function (string $file): void {
        expect(new CounterRepository($file)->totals())->toBe([
            'bombs' => 0,
            'tornadoes' => 0,
            'throws' => 0,
            'repairs' => 0,
        ]);
    });
});

it('adds to the totals and answers with all of them', function (): void {
    onDisk(static function (string $file): void {
        $counters = new CounterRepository($file);
        $counters->add([
            'bombs' => 2,
            'repairs' => 1,
        ]);

        $totals = $counters->add([
            'bombs' => 3,
            'throws' => 4,
        ]);

        expect($totals)->toBe([
            'bombs' => 5,
            'tornadoes' => 0,
            'throws' => 4,
            'repairs' => 1,
        ])->and($counters->totals())->toBe($totals);
    });
});

it('adds to what another worker has just written', function (): void {
    onDisk(static function (string $file): void {
        $one = new CounterRepository($file);
        $other = new CounterRepository($file);
        $one->add([
            'throws' => 1,
        ]);
        $other->add([
            'throws' => 10,
        ]);

        expect($one->add([
            'throws' => 100,
        ])['throws'])->toBe(111)
            ->and($other->totals()['throws'])->toBe(111);
    });
});

it('keeps the totals of an existing volume, and ignores a counter it does not know', function (): void {
    onDisk(static function (string $file): void {
        new CounterRepository($file)->add([
            'bombs' => 7,
        ]);
        new PDO('sqlite:' . $file)->exec("INSERT INTO counter (action, total) VALUES ('fireworks', 9)");

        expect(new CounterRepository($file)->totals())->toBe([
            'bombs' => 7,
            'tornadoes' => 0,
            'throws' => 0,
            'repairs' => 0,
        ]);
    });
});

it('keeps one connection for all its requests', function (): void {
    // A database in memory lasts as long as its connection.
    $counters = new CounterRepository(':memory:');
    $counters->add([
        'bombs' => 1,
    ]);

    expect($counters->totals()['bombs'])->toBe(1);
});

it('waits for another worker\'s write, a second at most', function (): void {
    onDisk(static function (string $file): void {
        new CounterRepository($file)->totals();
        $other = new PDO('sqlite:' . $file);
        $other->exec('BEGIN EXCLUSIVE');
        $start = microtime(true);

        expect(static fn (): array => new CounterRepository($file)->totals())->toThrow(PDOException::class, 'database is locked')
            ->and(microtime(true) - $start)->toBeGreaterThan(0.8)->toBeLessThan(1.9);
    });
});
