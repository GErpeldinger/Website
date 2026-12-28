<?php

declare(strict_types=1);

namespace App\Board\Service;

use App\Board\Enum\Action;
use App\Board\Exception\CountersUnavailable;
use App\Board\Repository\CounterRepository;
use Psr\Log\LoggerInterface;

/**
 * The site's live board: what every visitor did, added up, and told to all of them.
 *
 * @phpstan-import-type Counts from Action
 */
final readonly class LiveBoard
{
    /**
     * The one topic of the hub the page follows. Public: it only ever carries numbers.
     */
    public const string TOPIC = 'board';

    public function __construct(
        private CounterRepository $counters,
        private Hub $hub,
        private LoggerInterface $logger,
    ) {
    }

    /**
     * @return Counts empty when the storage is out of reach: the page goes without
     */
    public function totals(): array
    {
        try {
            return $this->counters->totals();
        } catch (CountersUnavailable $unavailable) {
            $this->logger->error('The live board could not be read: {reason}', [
                'reason' => $unavailable->getMessage(),
                'exception' => $unavailable,
            ]);

            return [];
        }
    }

    /**
     * @param Counts $done what one visitor did
     *
     * @return Counts the totals, these included
     *
     * @throws CountersUnavailable
     */
    public function count(array $done): array
    {
        $totals = $this->counters->add($done);
        // Two workers may publish in the other order than they added: the page keeps the highest.
        $this->hub->publish(self::TOPIC, $totals);

        return $totals;
    }
}
