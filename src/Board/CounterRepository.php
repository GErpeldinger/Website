<?php

declare(strict_types=1);

namespace App\Board;

use Doctrine\DBAL\Connection;
use Doctrine\DBAL\Exception;

/**
 * The totals of the live board, one row per action, in an SQLite file on a volume.
 *
 * Each worker has a connection of its own. An addition is one statement, so SQLite serialises them:
 * none is lost, and each worker is given the totals as they are after its own.
 *
 * @phpstan-import-type Counts from Action
 */
final readonly class CounterRepository
{
    // Asks nothing of the database: the site must start, and show its page, without its counters.
    public function __construct(
        private Connection $connection,
    ) {
    }

    /**
     * @return Counts
     *
     * @throws CountersUnavailable
     */
    public function totals(): array
    {
        return $this->everyAction($this->query('SELECT action, total FROM counter', []));
    }

    /**
     * @param Counts $counts
     *
     * @return Counts the totals as this addition leaves them
     *
     * @throws CountersUnavailable
     */
    public function add(array $counts): array
    {
        // "WHERE true" tells SQLite's parser that ON CONFLICT is not the condition of a join.
        return $this->everyAction($this->query(<<<'SQL'
            INSERT INTO counter (action, total)
            SELECT key, value FROM json_each(?) WHERE true
            ON CONFLICT (action) DO UPDATE SET total = total + excluded.total
            RETURNING action, total
            SQL
            , [json_encode($this->everyAction($counts), JSON_THROW_ON_ERROR)]));
    }

    /**
     * @param list<string> $parameters
     *
     * @return array<string, int>
     *
     * @throws CountersUnavailable
     */
    private function query(string $sql, array $parameters): array
    {
        try {
            $this->connection->executeStatement('CREATE TABLE IF NOT EXISTS counter (action TEXT PRIMARY KEY, total INTEGER NOT NULL) STRICT');

            /** @var array<string, int> */
            return $this->connection->fetchAllKeyValue($sql, $parameters);
        } catch (Exception $exception) {
            throw new CountersUnavailable($exception);
        }
    }

    /**
     * @param array<string, int> $counts
     *
     * @return Counts
     */
    private function everyAction(array $counts): array
    {
        $complete = [];
        foreach (Action::cases() as $action) {
            $complete[$action->value] = $counts[$action->value] ?? 0;
        }

        return $complete;
    }
}
