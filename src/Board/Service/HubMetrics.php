<?php

declare(strict_types=1);

namespace App\Board\Service;

/**
 * What the server measures of its hub, from Caddy's admin address, which only the container reaches.
 * A number, and nothing of who is there.
 */
final readonly class HubMetrics
{
    public function __construct(
        private string $url = 'http://localhost:2019/metrics',
    ) {
    }

    /**
     * @return ?int the streams open on the hub, null when the server does not say
     */
    public function followers(): ?int
    {
        $metrics = @file_get_contents($this->url, context: stream_context_create([
            'http' => [
                'timeout' => 1,
            ],
        ]));

        return preg_match('/^mercure_subscribers_connected (\d+)$/m', (string) $metrics, $found) === 1 ? (int) $found[1] : null;
    }
}
