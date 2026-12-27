<?php

declare(strict_types=1);

use App\Sky\Enum\TimeOfDay;
use App\Sky\Service\Daylight;
use App\Sky\Twig\SkyExtension;
use Twig\Attribute\AsTwigFunction;

covers(SkyExtension::class);

it('offers sky to the templates', function (): void {
    $attributes = new ReflectionMethod(SkyExtension::class, 'sky')->getAttributes(AsTwigFunction::class);

    expect($attributes)->toHaveCount(1)
        ->and($attributes[0]->newInstance()->name)->toBe('sky');
});

it('gives the sky of now and its next changes, as the client reads them', function (): void {
    $sky = new SkyExtension(new Daylight())->sky();
    /** @var list<array{at: int, time: string}> $changes */
    $changes = json_decode($sky['changes'], true, flags: JSON_THROW_ON_ERROR);

    expect(TimeOfDay::tryFrom($sky['time']))->not->toBeNull()
        ->and(array_keys($changes))->toBe([0, 1, 2, 3])
        ->and(array_keys($changes[0]))->toBe(['at', 'time'])
        ->and(array_count_values(array_column($changes, 'time')))->toEqual([
            'dusk' => 2,
            'day' => 1,
            'night' => 1,
        ])
        // Milliseconds, the client's unit: the first change is within a day.
        ->and($changes[0]['at'] / 1000)->toBeGreaterThan(time())
        ->and($changes[0]['at'] / 1000)->toBeLessThan(time() + 86_400);
});
