<?php

declare(strict_types=1);

namespace App\Sky\Twig;

use App\Sky\Service\Daylight;
use Twig\Attribute\AsTwigFunction;

/**
 * The sky of the page: rendered with it, so the first paint is right and no script is needed.
 */
final readonly class SkyExtension
{
    public function __construct(
        private Daylight $daylight,
    ) {
    }

    /**
     * @return array{time: string, changes: string} the sky of now, and its next changes as JSON:
     *                                              `at` in milliseconds, like the client's clock, and `time`
     */
    #[AsTwigFunction(name: 'sky')]
    public function sky(): array
    {
        $now = new \DateTimeImmutable();

        $changes = [];
        foreach ($this->daylight->changesAfter($now) as $timestamp => $time) {
            $changes[] = [
                'at' => $timestamp * 1000,
                'time' => $time,
            ];
        }

        return [
            'time' => $this->daylight->at($now)->value,
            'changes' => json_encode($changes, JSON_THROW_ON_ERROR),
        ];
    }
}
