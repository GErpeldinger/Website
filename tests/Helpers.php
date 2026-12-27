<?php

declare(strict_types=1);

use App\Kernel;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Symfony\Component\Filesystem\Filesystem;

/**
 * A connection set up as the site's, on a database of the test's own. In memory, it lasts as long as
 * the connection; two connections on one file are two workers.
 */
function database(string $path = ':memory:'): Connection
{
    $kernel = new Kernel('test', true);
    $kernel->boot();
    /** @var Connection $site */
    $site = $kernel->getContainer()->get('doctrine.dbal.default_connection');
    $kernel->shutdown();

    return DriverManager::getConnection([
        ...$site->getParams(),
        'path' => $path,
    ]);
}

/**
 * @param Closure(string): void $test is given the path of an empty file, removed after it
 */
function onDisk(Closure $test): void
{
    $file = (string) tempnam(sys_get_temp_dir(), 'counts');
    try {
        $test($file);
    } finally {
        new Filesystem()->remove($file);
    }
}
