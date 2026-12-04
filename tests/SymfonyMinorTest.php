<?php

declare(strict_types=1);

/**
 * @return array<array-key, mixed>
 */
function projectJson(string $file): array
{
    /** @var array<array-key, mixed> */
    return json_decode((string) file_get_contents(__DIR__ . "/../{$file}"), true, flags: JSON_THROW_ON_ERROR);
}

/**
 * Dependabot resolves without Flex (dependabot-core#4631), so it ignores extra.symfony.require.
 *
 * @param array{extra: array{symfony: array{require: string}}} $composer
 * @param array{packages: list<array{name: string, version: string}>, packages-dev: list<array{name: string, version: string}>} $lock
 *
 * @return list<string> the "name version" of each symfony/* component outside the required minor
 */
function symfonyOutsideRequiredMinor(array $composer, array $lock): array
{
    $required = $composer['extra']['symfony']['require'];
    if (preg_match('/^\d+\.\d+\.\*$/', $required) !== 1) {
        throw new LogicException("extra.symfony.require must look like 8.2.*, got \"{$required}\".");
    }

    $minor = substr($required, 0, -1);
    $drifted = [];
    // Flex only constrains the monorepo's components. Flex, the contracts and the polyfills are
    // versioned on their own; any other symfony/* package must follow, so a new one fails loudly.
    foreach ([...$lock['packages'], ...$lock['packages-dev']] as $package) {
        $version = ltrim($package['version'], 'v');
        if (preg_match('#^symfony/(?!flex$|polyfill-|.+-contracts$)#', $package['name']) === 1 && ! str_starts_with($version, $minor)) {
            $drifted[] = "{$package['name']} {$version}";
        }
    }

    return $drifted;
}

it('flags a symfony package outside the required minor', function (string $name, string $version, array $expected): void {
    expect(symfonyOutsideRequiredMinor(
        [
            'extra' => [
                'symfony' => [
                    'require' => '8.2.*',
                ],
            ],
        ],
        [
            'packages' => [[
                'name' => $name,
                'version' => $version,
            ]],
            'packages-dev' => [],
        ],
    ))->toBe($expected);
})->with([
    'the required minor' => ['symfony/routing', 'v8.2.5', []],
    'one minor up' => ['symfony/routing', 'v8.3.0', ['symfony/routing 8.3.0']],
    'minor 20, not 2' => ['symfony/routing', 'v8.20.1', ['symfony/routing 8.20.1']],
    'a lower minor' => ['symfony/routing', 'v8.1.9', ['symfony/routing 8.1.9']],
    'the previous major' => ['symfony/process', 'v7.4.0', ['symfony/process 7.4.0']],
    'the next major' => ['symfony/process', 'v9.0.0', ['symfony/process 9.0.0']],
    'flex' => ['symfony/flex', 'v2.12.0', []],
    'a contracts package' => ['symfony/cache-contracts', 'v3.8.1', []],
    'a polyfill' => ['symfony/polyfill-mbstring', 'v1.43.3', []],
    'another vendor' => ['twig/twig', 'v3.0.0', []],
]);

it('throws on an unusable extra.symfony.require', function (): void {
    symfonyOutsideRequiredMinor(
        [
            'extra' => [
                'symfony' => [
                    'require' => '^8.2',
                ],
            ],
        ],
        [
            'packages' => [],
            'packages-dev' => [],
        ],
    );
})->throws(LogicException::class);

it('also reads packages-dev', function (): void {
    expect(symfonyOutsideRequiredMinor(
        [
            'extra' => [
                'symfony' => [
                    'require' => '8.2.*',
                ],
            ],
        ],
        [
            'packages' => [],
            'packages-dev' => [[
                'name' => 'symfony/yaml',
                'version' => 'v8.3.0',
            ]],
        ],
    ))->toBe(['symfony/yaml 8.3.0']);
});

it('locks every Symfony component in the minor of extra.symfony.require', function (): void {
    /** @var array{extra: array{symfony: array{require: string}}} $composer */
    $composer = projectJson('composer.json');
    /** @var array{packages: list<array{name: string, version: string}>, packages-dev: list<array{name: string, version: string}>} $lock */
    $lock = projectJson('composer.lock');
    $drifted = symfonyOutsideRequiredMinor($composer, $lock);

    expect($drifted)->toBe([], 'Outside extra.symfony.require: ' . implode(', ', $drifted)
        . '. Move every symfony/* package and extra.symfony.require together.');
});
