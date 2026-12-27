<?php

declare(strict_types=1);

use App\Sky\Enum\TimeOfDay;
use App\Sky\Service\Daylight;

covers(Daylight::class);

/**
 * @param array<int, TimeOfDay> $changes
 *
 * @return array<string, string> time in Paris => sky
 */
function readable(array $changes): array
{
    $paris = new DateTimeZone('Europe/Paris');
    $read = [];
    foreach ($changes as $timestamp => $sky) {
        $read[new DateTimeImmutable('@' . $timestamp)->setTimezone($paris)->format('d H:i')] = $sky->value;
    }

    return $read;
}

it('follows the sun over France, a dusk on each side of the night', function (string $moment, TimeOfDay $sky): void {
    expect(new Daylight()->at(new DateTimeImmutable($moment, new DateTimeZone('Europe/Paris'))))->toBe($sky);
})->with([
    'the middle of a winter night' => ['2026-12-21 00:10', TimeOfDay::Night],
    'before dawn in winter' => ['2026-12-21 07:00', TimeOfDay::Night],
    'dawn in winter' => ['2026-12-21 08:00', TimeOfDay::Dusk],
    'noon in winter' => ['2026-12-21 12:00', TimeOfDay::Day],
    'sunset in winter' => ['2026-12-21 17:30', TimeOfDay::Dusk],
    'dinner in winter' => ['2026-12-21 20:00', TimeOfDay::Night],
    'before midnight in winter' => ['2026-12-21 23:59', TimeOfDay::Night],
    'dinner in summer' => ['2026-06-21 20:00', TimeOfDay::Day],
    'late evening in summer' => ['2026-06-21 22:15', TimeOfDay::Dusk],
    'the middle of a summer night' => ['2026-06-22 01:00', TimeOfDay::Night],
]);

it('reads the moment, whatever its time zone', function (): void {
    expect(new Daylight()->at(new DateTimeImmutable('2026-06-21 19:00', new DateTimeZone('UTC'))))->toBe(TimeOfDay::Day)
        ->and(new Daylight()->at(new DateTimeImmutable('2026-06-21 19:00', new DateTimeZone('America/New_York'))))->toBe(TimeOfDay::Night)
        ->and(new Daylight()->at(new DateTimeImmutable('2026-06-22 08:00', new DateTimeZone('Pacific/Kiritimati'))))->toBe(TimeOfDay::Day);
});

it('gives the next four changes, a whole day of them', function (string $moment, array $changes): void {
    $next = new Daylight()->changesAfter(new DateTimeImmutable($moment, new DateTimeZone('Europe/Paris')));

    expect(readable($next))->toBe($changes);
})->with([
    'from the night' => ['2026-12-21 00:10', [
        '21 07:17' => 'dusk',
        '21 08:30' => 'day',
        '21 17:05' => 'dusk',
        '21 18:18' => 'night',
    ]],
    'from the day' => ['2026-12-21 12:00', [
        '21 17:05' => 'dusk',
        '21 18:18' => 'night',
        '22 07:17' => 'dusk',
        '22 08:31' => 'day',
    ]],
    'from the last minutes of a day' => ['2026-12-21 23:59', [
        '22 07:17' => 'dusk',
        '22 08:31' => 'day',
        '22 17:05' => 'dusk',
        '22 18:19' => 'night',
    ]],
]);

it('counts a change as past from its first second', function (): void {
    $daylight = new Daylight();
    $sunrise = (int) array_key_first($daylight->changesAfter(new DateTimeImmutable('2026-12-21 08:20', new DateTimeZone('Europe/Paris'))));

    expect($daylight->at(new DateTimeImmutable('@' . ($sunrise - 1))))->toBe(TimeOfDay::Dusk)
        ->and($daylight->at(new DateTimeImmutable('@' . $sunrise)))->toBe(TimeOfDay::Day)
        ->and((int) array_key_first($daylight->changesAfter(new DateTimeImmutable('@' . $sunrise))))->toBeGreaterThan($sunrise);
});
