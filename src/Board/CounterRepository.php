<?php

declare(strict_types=1);

namespace App\Board;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * The totals of the live board, one row per action, in an SQLite file on a volume.
 *
 * Each worker has a connection of its own. An addition is one statement, so SQLite serialises them:
 * none is lost, and each worker is given the totals as they are after its own.
 *
 * @phpstan-import-type Counts from Action
 */
final class CounterRepository
{
    private ?\PDO $connection = null;

    public function __construct(
        #[Autowire(param: 'app.counts_file')]
        private readonly string $file,
    ) {
    }

    /**
     * @return Counts
     */
    public function totals(): array
    {
        return $this->everyAction($this->query('SELECT action, total FROM counter', []));
    }

    /**
     * @param Counts $counts
     *
     * @return Counts the totals as this addition leaves them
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
     */
    private function query(string $sql, array $parameters): array
    {
        $statement = $this->connection()->prepare($sql);
        $statement->execute($parameters);

        /** @var array<string, int> */
        return $statement->fetchAll(\PDO::FETCH_KEY_PAIR);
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

    // Opened at the first use: the site must start, and show its page, without its counters.
    private function connection(): \PDO
    {
        if ($this->connection instanceof \PDO) {
            return $this->connection;
        }

        // A second to wait for another worker's write, not PDO's 60: the page is held meanwhile.
        $connection = new \PDO('sqlite:' . $this->file, options: [
            \PDO::ATTR_TIMEOUT => 1,
        ]);
        $connection->exec('CREATE TABLE IF NOT EXISTS counter (action TEXT PRIMARY KEY, total INTEGER NOT NULL) STRICT');

        return $this->connection = $connection;
    }
}
