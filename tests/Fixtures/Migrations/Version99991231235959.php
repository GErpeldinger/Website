<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * A migration that is wrong, once it has already changed the database. For the tests, and for
 * `make prod-test`, which gives it to the production image.
 */
final class Version99991231235959 extends AbstractMigration
{
    #[\Override]
    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE half_done (id INTEGER PRIMARY KEY) STRICT');
        $this->addSql("UPDATE counter SET total = 0 WHERE action = 'bombs'");
        $this->addSql('INSERT INTO nowhere (id) VALUES (1)');
    }
}
