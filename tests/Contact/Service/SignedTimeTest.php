<?php

declare(strict_types=1);

use App\Contact\Service\SignedTime;
use Symfony\Component\Clock\MockClock;

covers(SignedTime::class);

it('says how long ago it was signed', function (): void {
    $clock = new MockClock('2026-12-27 12:00:00');
    $time = new SignedTime($clock, 'secret');
    $signed = $time->now();

    expect($time->age($signed))->toBe(0);

    $clock->sleep(75);

    expect($time->age($signed))->toBe(75);
});

it('knows its own signature, whatever it starts with', function (): void {
    $clock = new MockClock('2026-12-27 12:00:00');
    $time = new SignedTime($clock, 'secret');

    foreach (range(1, 300) as $ignored) {
        $clock->sleep(1);
        expect($time->age($time->now()))->toBe(0);
    }
});

it('does not know a time that the site did not sign', function (Closure $forge): void {
    $clock = new MockClock('2026-12-27 12:00:00');
    $forged = $forge($clock);
    assert(is_string($forged));

    expect(new SignedTime($clock, 'secret')->age($forged))->toBeNull();
})->with([
    'nothing' => [
        static fn (): string => '',
    ],
    'a time alone' => [
        static fn (MockClock $clock): string => (string) $clock->now()->getTimestamp(),
    ],
    'no signature' => [
        static fn (MockClock $clock): string => $clock->now()->getTimestamp() . '-',
    ],
    'another secret' => [
        static fn (MockClock $clock): string => new SignedTime($clock, 'other')->now(),
    ],
    'another time' => [
        static fn (MockClock $clock): string => '1' . new SignedTime($clock, 'secret')->now(),
    ],
    // The same key signs other things for Symfony.
    'the time signed for another use' => [
        static fn (MockClock $clock): string => $clock->now()->getTimestamp() . '-' . hash_hmac('sha256', (string) $clock->now()->getTimestamp(), 'secret'),
    ],
]);
