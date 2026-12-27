<?php

declare(strict_types=1);

arch('follows the PHP preset')->preset()->php();

arch('follows the security preset')->preset()->security();

arch('follows the strict preset')->preset()->strict();

// Only Page puts domains together. Read from src/, so a new domain is covered as it is.
$directories = glob(__DIR__ . '/../src/*', GLOB_ONLYDIR);
assert($directories !== false);
$domains = array_map(basename(...), $directories);

foreach (array_diff($domains, ['Page']) as $domain) {
    arch("keeps {$domain} apart from the other domains")
        ->expect("App\\{$domain}")
        ->not->toUse(array_values(array_map(
            static fn (string $other): string => "App\\{$other}",
            array_diff($domains, [$domain]),
        )));
}
