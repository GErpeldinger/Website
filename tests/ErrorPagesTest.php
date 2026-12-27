<?php

declare(strict_types=1);

use App\Kernel;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Component\Console\Tester\CommandTester;
use Symfony\Component\DomCrawler\Crawler;
use Symfony\Component\Filesystem\Filesystem;

const ERROR_CODES = [403, 404, 500, 502, 503];

/**
 * The page the image build writes for an error: the command it runs, without debug as there.
 */
function errorPage(int $code, string $locale): string
{
    $directory = sys_get_temp_dir() . '/errors-' . bin2hex(random_bytes(6));
    $before = $_SERVER['DEFAULT_LOCALE'];
    $_SERVER['DEFAULT_LOCALE'] = $_ENV['DEFAULT_LOCALE'] = $locale;
    $kernel = new Kernel('test', false);

    try {
        $kernel->boot();
        new CommandTester(new Application($kernel)->find('error:dump'))
            ->execute([
                'path' => $directory,
                'status-codes' => [(string) $code],
            ]);

        return (string) file_get_contents("{$directory}/{$code}.html");
    } finally {
        $kernel->shutdown();
        $_SERVER['DEFAULT_LOCALE'] = $_ENV['DEFAULT_LOCALE'] = $before;
        new Filesystem()->remove($directory);
    }
}

dataset('error pages', function (): Generator {
    foreach (ERROR_CODES as $code) {
        foreach (['fr', 'en'] as $locale) {
            yield "{$code} {$locale}" => [$code, $locale];
        }
    }
});

it('says the error in the language of the page, under one heading', function (int $code, string $locale): void {
    $page = new Crawler(errorPage($code, $locale));

    expect($page->filter('html')->attr('lang'))->toBe($locale)
        ->and($page->filter('h1')->count())->toBe(1)
        ->and($page->filter('h1')->text())->toStartWith($locale === 'fr' ? "Erreur {$code}\u{A0}: " : "Error {$code}: ")
        ->and($page->filter('link[rel="stylesheet"][href="/build/assets/errors-7b2e8d40.css"]')->count())->toBe(1)
        ->and($page->filter('body')->text())->not->toMatch('/\berror\.\w/');
})->with('error pages');

it('offers one main way out, and only the refused page none to the site', function (int $code, string $locale): void {
    $actions = new Crawler(errorPage($code, $locale))->filter('.error-actions a');
    $home = $actions->reduce(static fn (Crawler $link): bool => $link->attr('href') === "/{$locale}/");
    $retry = $actions->reduce(static fn (Crawler $link): bool => $link->attr('href') === '');

    expect($actions->filter('[data-emphasis="action"]')->count())->toBe(1)
        ->and($home->count())->toBe(in_array($code, [404, 500], true) ? 1 : 0)
        ->and($retry->count())->toBe($code >= 500 ? 1 : 0);
})->with('error pages');

// The allowlist refuses the icon too, and it stays so: the page doesn't ask for it.
it('has the icon of the site, but for the refused visitor', function (int $code, string $locale): void {
    $icons = new Crawler(errorPage($code, $locale))->filter('link[rel="icon"], link[rel="apple-touch-icon"]');

    expect($icons->count())->toBe($code === 403 ? 0 : 3);
})->with('error pages');

it('draws with the site\'s monkey and nothing the policy blocks or the page lacks', function (int $code, string $locale): void {
    $html = errorPage($code, $locale);
    $page = new Crawler($html);
    $ids = $page->filter('[id]')->each(static fn (Crawler $node): string => (string) $node->attr('id'));
    preg_match_all('/(?:href="|url\()#([^")]+)/', $html, $references);

    expect($page->filter('.monkey')->count())->toBe(1)
        ->and($page->filter('script, style, [style], [data-controller]')->count())->toBe(0)
        ->and($ids)->toBe(array_values(array_unique($ids)))
        ->and(array_diff($references[1], $ids))->toBe([]);
})->with('error pages');

it('tells the 502 and the 503 apart on the sign and on the board', function (): void {
    $drawing = static fn (int $code): string => new Crawler(errorPage($code, 'fr'))->filter('.error-art')->first()->html();

    expect($drawing(502))->not->toBe($drawing(503));
});
