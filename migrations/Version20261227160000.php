<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261227160000 extends AbstractMigration
{
    #[\Override]
    public function getDescription(): string
    {
        return 'The totals of the live board, one row per action.';
    }

    #[\Override]
    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE counter (action TEXT PRIMARY KEY, total INTEGER NOT NULL) STRICT');
    }
}
