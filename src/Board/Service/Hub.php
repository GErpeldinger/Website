<?php

declare(strict_types=1);

namespace App\Board\Service;

use Psr\Log\LoggerInterface;

/**
 * FrankenPHP's Mercure hub, which its own function publishes to in-process, without a token.
 */
final readonly class Hub
{
    public function __construct(
        private LoggerInterface $logger,
        private \Closure|string $function = 'mercure_publish',
    ) {
    }

    /**
     * Never fails: what is published is on its way to the visitors, not the record of it.
     *
     * @param array<string, ?int> $data
     */
    public function publish(string $topic, array $data): void
    {
        // Asked here and not when the container is built: the console, which builds it, has no hub.
        if (! is_callable($this->function)) {
            return;
        }

        try {
            ($this->function)($topic, json_encode($data, JSON_THROW_ON_ERROR));
        } catch (\Throwable $throwable) {
            $this->logger->error('The live board could not be published: {reason}', [
                'reason' => $throwable->getMessage(),
                'exception' => $throwable,
            ]);
        }
    }
}
