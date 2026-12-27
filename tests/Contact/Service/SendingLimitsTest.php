<?php

declare(strict_types=1);

use App\Contact\Enum\Refusal;
use App\Contact\Service\SendingLimits;

covers(SendingLimits::class);

/**
 * @return list<Refusal|null> the answers to so many messages in a row
 */
function sendings(SendingLimits $limits, string $address, int $count): array
{
    return array_map(static fn (): ?Refusal => $limits->refuse($address), range(1, $count));
}

it('lets an address try five times an hour, and goes on for the others', function (): void {
    $limits = service(SendingLimits::class, SendingLimits::class);

    expect(sendings($limits, '203.0.113.9', 6))->toBe([null, null, null, null, null, Refusal::TooManyFromOne])
        ->and($limits->refuse('203.0.113.10'))->toBeNull();
});

it('takes an IPv6 network for one address', function (): void {
    $limits = service(SendingLimits::class, SendingLimits::class);
    sendings($limits, '2001:db8:0:1::1', 5);

    expect($limits->refuse('2001:db8:0:1:ffff::2'))->toBe(Refusal::TooManyFromOne)
        ->and($limits->refuse('2001:db8:0:2::1'))->toBeNull();
});

it('lets forty messages a day leave the site', function (): void {
    $limits = service(SendingLimits::class, SendingLimits::class);
    foreach (range(1, 39) as $ignored) {
        $limits->countSent();
    }

    expect($limits->refuse('203.0.113.8'))->toBeNull();

    $limits->countSent();

    expect($limits->refuse('203.0.113.9'))->toBe(Refusal::TooManyToday);
});

it('does not count a try as a message that left', function (): void {
    $limits = service(SendingLimits::class, SendingLimits::class);
    foreach (range(1, 9) as $visitor) {
        sendings($limits, "203.0.113.{$visitor}", 5);
    }

    expect($limits->refuse('203.0.113.10'))->toBeNull();
});
