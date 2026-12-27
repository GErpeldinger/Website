<?php

declare(strict_types=1);

use App\Board\Exception\CountersUnavailable;
use App\Board\Repository\CounterRepository;

covers(CounterRepository::class);

it('starts at zero in a new database', function (): void {
    onDisk(static function (string $file): void {
        expect(new CounterRepository(database($file))->totals())->toBe([
            'bombs' => 0,
            'tornadoes' => 0,
            'throws' => 0,
            'repairs' => 0,
        ]);
    });
});

it('adds to the totals and answers with all of them', function (): void {
    onDisk(static function (string $file): void {
        $counters = new CounterRepository(database($file));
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
        $one = new CounterRepository(database($file));
        $other = new CounterRepository(database($file));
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
        new CounterRepository(database($file))->add([
            'bombs' => 7,
        ]);
        database($file)->executeStatement("INSERT INTO counter (action, total) VALUES ('fireworks', 9)");

        expect(new CounterRepository(database($file))->totals())->toBe([
            'bombs' => 7,
            'tornadoes' => 0,
            'throws' => 0,
            'repairs' => 0,
        ]);
    });
});

it('keeps one connection for all its requests', function (): void {
    // A database in memory lasts as long as its connection.
    $counters = new CounterRepository(database());
    $counters->add([
        'bombs' => 1,
    ]);

    expect($counters->totals()['bombs'])->toBe(1);
});

it('waits for another worker\'s write, a second at most', function (): void {
    onDisk(static function (string $file): void {
        $counters = new CounterRepository(database($file));
        $counters->totals();
        $other = database($file);
        $other->executeStatement('BEGIN EXCLUSIVE');
        $start = microtime(true);

        expect(static fn (): array => $counters->totals())->toThrow(CountersUnavailable::class, 'database is locked')
            ->and(microtime(true) - $start)->toBeGreaterThan(0.8)->toBeLessThan(1.9);
    });
});

it('works again on the same connection once the lock is gone', function (): void {
    onDisk(static function (string $file): void {
        $counters = new CounterRepository(database($file));
        $counters->totals();
        $other = database($file);
        $other->executeStatement('BEGIN EXCLUSIVE');
        expect(static fn (): array => $counters->add([
            'bombs' => 1,
        ]))->toThrow(CountersUnavailable::class);
        $other->executeStatement('ROLLBACK');

        expect($counters->add([
            'bombs' => 1,
        ])['bombs'])->toBe(1);
    });
});
