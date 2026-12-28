<?php

declare(strict_types=1);

use App\Board\Repository\CounterRepository;
use App\Board\Service\Audience;
use App\Board\Service\Hub;
use App\Board\Service\HubMetrics;
use App\Kernel;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Doctrine\Migrations\Configuration\Connection\ExistingConnection;
use Doctrine\Migrations\Configuration\Migration\ExistingConfiguration;
use Doctrine\Migrations\DependencyFactory;
use Doctrine\Migrations\Tools\Console\Command\MigrateCommand;
use Psr\Cache\CacheItemPoolInterface;
use Psr\Log\NullLogger;
use Symfony\Component\Cache\Adapter\ArrayAdapter;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\DependencyInjection\ContainerInterface;
use Symfony\Component\Filesystem\Filesystem;

/**
 * @template T of object
 *
 * @param class-string<T> $class
 *
 * @return T a service of the site, as it is configured for the tests
 */
function service(string $id, string $class): object
{
    $kernel = new Kernel('test', true);
    $kernel->boot();
    /** @var ContainerInterface $container */
    // @phpstan-ignore symfonyContainer.serviceNotFound (PHPStan reads the dev container)
    $container = $kernel->getContainer()->get('test.service_container');
    $service = $container->get($id);
    assert($service instanceof $class);

    return $service;
}

/**
 * A connection set up as the site's, on a database of the test's own, without its tables. In memory,
 * it lasts as long as the connection; two connections on one file are two workers.
 */
function emptyDatabase(string $path = ':memory:'): Connection
{
    return DriverManager::getConnection([
        ...service('doctrine.dbal.default_connection', Connection::class)->getParams(),
        'path' => $path,
    ]);
}

/**
 * Runs the site's own migrations, with the command that the container starts with.
 *
 * @param list<class-string> $more migrations to run after them
 */
function migrate(Connection $connection, array $more = []): CommandTester
{
    $configuration = service('doctrine.migrations.dependency_factory', DependencyFactory::class)->getConfiguration();
    foreach ($more as $class) {
        $configuration->addMigrationClass($class);
    }

    $command = new CommandTester(new MigrateCommand(
        DependencyFactory::fromConnection(new ExistingConfiguration($configuration), new ExistingConnection($connection)),
    ));
    $command->execute([], [
        'interactive' => false,
    ]);

    return $command;
}

/**
 * The same as emptyDatabase(), with the tables.
 */
function database(string $path = ':memory:'): Connection
{
    $connection = emptyDatabase($path);
    migrate($connection);

    return $connection;
}

/**
 * Gives the site of a test a database with the tables, or the one given. Its own has none.
 *
 * @param mixed $container PHPStan can't see that Pest binds each test to the WebTestCase
 */
function counters(mixed $container, ?Connection $database = null): CounterRepository
{
    assert($container instanceof ContainerInterface);
    $counters = new CounterRepository($database ?? database());
    $container->set(CounterRepository::class, $counters);

    return $counters;
}

/**
 * The server's metrics, as this text.
 */
function hubMetrics(string $metrics): HubMetrics
{
    return new HubMetrics('data://text/plain;base64,' . base64_encode($metrics));
}

/**
 * The visitors online, with so many streams open on a hub that tells nobody.
 */
function audience(CacheItemPoolInterface $memory, int $followers = 0): Audience
{
    return new Audience(hubMetrics("mercure_subscribers_connected {$followers}"), new Hub(new NullLogger()), $memory, new NullLogger());
}

/**
 * Gives the site of a test a hub with so many streams open, not counted yet.
 *
 * @param mixed $container PHPStan can't see that Pest binds each test to the WebTestCase
 */
function followers(mixed $container, int $followers): Audience
{
    assert($container instanceof ContainerInterface);
    $audience = audience(new ArrayAdapter(), $followers);
    $container->set(Audience::class, $audience);

    return $audience;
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
