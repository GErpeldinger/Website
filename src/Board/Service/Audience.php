<?php

declare(strict_types=1);

namespace App\Board\Service;

use Psr\Cache\CacheItemPoolInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Target;

/**
 * How many visitors are online: how many pages follow the hub. The server's clock has it looked at
 * again every 2 s (the Caddyfile), so any number of arrivals and departures makes one message.
 */
final readonly class Audience
{
    public function __construct(
        private HubMetrics $metrics,
        private Hub $hub,
        #[Target('board.audience')]
        private CacheItemPoolInterface $memory,
        private LoggerInterface $logger,
    ) {
    }

    /**
     * @return ?int as of the last look, null when it is not known
     */
    public function online(): ?int
    {
        /** @var ?int */
        return $this->memory->getItem('online')
            ->get();
    }

    /**
     * Looks again, and tells every visitor when the number changed.
     */
    public function refresh(): void
    {
        $item = $this->memory->getItem('online');
        $online = $this->metrics->followers();
        // Nothing kept is not the same as a number kept as unknown, which the log already says.
        $changed = ! $item->isHit() || $item->get() !== $online;
        // Before it is told: a page that connects in between then reads the new number. For 10 s: after
        // a few looks that did not happen, it is no longer known.
        $this->memory->save($item->set($online)->expiresAfter(10));
        if (! $changed) {
            return;
        }

        if ($online === null) {
            $this->logger->error('The visitors online could not be counted.');
        }

        $this->hub->publish(LiveBoard::TOPIC, [
            'online' => $online,
        ]);
    }
}
