<?php

declare(strict_types=1);

use Doctrine\DBAL\Connection;
use DoctrineMigrations\Version99991231235959;
use Symfony\Component\Console\Tester\CommandTester;

/**
 * @return list<array<string, mixed>> the tables, the statements they come from and what was run
 */
function databaseState(Connection $database): array
{
    return [
        ...$database->fetchAllAssociative('SELECT name, sql FROM sqlite_master ORDER BY name'),
        ...$database->fetchAllAssociative('SELECT * FROM counter'),
        ...$database->fetchAllAssociative('SELECT * FROM doctrine_migration_versions'),
    ];
}

it('creates the tables of an empty database, every one of them strict', function (): void {
    $database = emptyDatabase();
    $command = migrate($database);
    $loose = "SELECT name FROM pragma_table_list WHERE schema = 'main' AND strict = 0 AND name NOT LIKE 'sqlite_%'";

    expect($command->getStatusCode())->toBe(0)
        ->and($database->fetchOne('SELECT count(*) FROM counter'))->toBe(0)
        ->and($database->fetchFirstColumn($loose))->toBe(['doctrine_migration_versions']);
});

it('changes nothing in a database that is up to date', function (): void {
    $database = database();
    $database->executeStatement("INSERT INTO counter (action, total) VALUES ('bombs', 7)");
    $before = databaseState($database);

    expect(migrate($database)->getStatusCode())->toBe(0)
        ->and(databaseState($database))->toBe($before);
});

it('lets an older release start on the database of a newer one', function (): void {
    $database = database();
    $database->executeStatement("INSERT INTO doctrine_migration_versions (version) VALUES ('DoctrineMigrations\\Version99990101000000')");
    $before = databaseState($database);

    expect(migrate($database)->getStatusCode())->toBe(0)
        ->and(databaseState($database))->toBe($before);
});

it('leaves the database as it was when a migration is wrong', function (): void {
    require_once __DIR__ . '/Fixtures/Migrations/Version99991231235959.php';
    $database = database();
    $database->executeStatement("INSERT INTO counter (action, total) VALUES ('bombs', 7)");
    $before = databaseState($database);

    expect(static fn (): CommandTester => migrate($database, [Version99991231235959::class]))->toThrow(Exception::class, 'no such table: nowhere')
        ->and(databaseState($database))->toBe($before);
});

it('runs none of the pending migrations when one of them is wrong', function (): void {
    require_once __DIR__ . '/Fixtures/Migrations/Version99991231235959.php';
    $database = emptyDatabase();

    expect(static fn (): CommandTester => migrate($database, [Version99991231235959::class]))->toThrow(Exception::class, 'no such table: nowhere')
        ->and($database->fetchFirstColumn("SELECT name FROM sqlite_master WHERE type = 'table'"))->toBe(['doctrine_migration_versions'])
        ->and($database->fetchOne('SELECT count(*) FROM doctrine_migration_versions'))->toBe(0);
});
