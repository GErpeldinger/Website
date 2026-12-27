<?php

declare(strict_types=1);

namespace App\Sky\Service;

use App\Sky\Enum\TimeOfDay;

/**
 * Which sky France is under, from the sun: day while it is up, night once it is 12 degrees under
 * the horizon, and dusk between the two, morning and evening.
 */
final readonly class Daylight
{
    // The middle of the country: no place more precise is meant.
    // Pest can't map coverage to a constant, so its mutants would be reported uncovered; the test of the changes, to the minute, guards both.
    private const float LATITUDE = 46.5; // @pest-mutate-ignore

    private const float LONGITUDE = 2.5; // @pest-mutate-ignore

    public function at(\DateTimeImmutable $moment): TimeOfDay
    {
        $sky = TimeOfDay::Night;
        foreach ($this->changesAround($moment) as $timestamp => $next) {
            if ($timestamp <= $moment->getTimestamp()) {
                $sky = $next;
            }
        }

        return $sky;
    }

    /**
     * The next four changes of the sky, which are a whole day of them.
     *
     * @return array<int, TimeOfDay> timestamp => the sky from then on
     */
    public function changesAfter(\DateTimeImmutable $moment): array
    {
        $next = array_filter(
            $this->changesAround($moment),
            static fn (int $timestamp): bool => $timestamp > $moment->getTimestamp(),
            ARRAY_FILTER_USE_KEY,
        );

        return array_slice($next, 0, 4, preserve_keys: true);
    }

    /**
     * The changes of today and tomorrow, in order. Midnight UTC, where a day starts, is always at
     * night in France.
     *
     * @return array<int, TimeOfDay>
     */
    private function changesAround(\DateTimeImmutable $moment): array
    {
        $today = $moment->setTimezone(new \DateTimeZone('UTC'));

        $changes = [];
        foreach (['noon', 'tomorrow noon'] as $day) {
            /** @var array<string, int> $sun booleans are for the poles, where the sun may not rise or set */
            $sun = date_sun_info($today->modify($day)->getTimestamp(), self::LATITUDE, self::LONGITUDE);
            $changes[$sun['nautical_twilight_begin']] = TimeOfDay::Dusk;
            $changes[$sun['sunrise']] = TimeOfDay::Day;
            $changes[$sun['sunset']] = TimeOfDay::Dusk;
            $changes[$sun['nautical_twilight_end']] = TimeOfDay::Night;
        }

        return $changes;
    }
}
