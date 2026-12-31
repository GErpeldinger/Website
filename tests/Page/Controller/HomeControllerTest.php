<?php

declare(strict_types=1);

use App\Page\Controller\HomeController;
use App\Sky\Enum\TimeOfDay;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\DomCrawler\Crawler;

pest()->extend(WebTestCase::class);

covers(HomeController::class);

// The client comes in as mixed: PHPStan can't see that Pest binds each test to the WebTestCase.
function homePage(mixed $client, string $locale): Crawler
{
    assert($client instanceof KernelBrowser);

    return $client->request('GET', "/{$locale}/");
}

it('shows the name as the only heading, and says what he does in the title, in each language', function (string $locale, string $title): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    $crawler = $client->request('GET', "/{$locale}/");

    expect($client->getResponse()->getStatusCode())->toBe(200)
        ->and($crawler->filter('html')->attr('lang'))->toBe($locale)
        ->and($crawler->filter('h1')->count())->toBe(1)
        ->and($crawler->filter('h1')->text())->toBe('Guillaume Erpeldinger')
        ->and($crawler->filter('title')->text())->toBe($title);
})->with([
    'fr' => ['fr', 'Guillaume Erpeldinger – Développeur web'],
    'en' => ['en', 'Guillaume Erpeldinger – Web developer'],
]);

it('points the canonical link at itself and hreflang at each language', function (string $locale): void {
    $crawler = homePage(static::createClient(), $locale);

    expect($crawler->filter('link[rel="canonical"]')->attr('href'))->toBe("http://localhost/{$locale}/")
        ->and($crawler->filter('link[rel="alternate"][hreflang="fr"]')->attr('href'))->toBe('http://localhost/fr/')
        ->and($crawler->filter('link[rel="alternate"][hreflang="en"]')->attr('href'))->toBe('http://localhost/en/')
        ->and($crawler->filter('link[rel="alternate"][hreflang="x-default"]')->attr('href'))->toBe('http://localhost/')
        ->and($crawler->filter('link[rel="alternate"]')->count())->toBe(3);
})->with(['fr', 'en']);

it('describes itself to who shares it, with absolute addresses', function (string $locale, string $described, string $language, string $other): void {
    $page = homePage(static::createClient(), $locale);
    $meta = [];
    foreach ($page->filter('meta[property], meta[name^="twitter:"]') as $node) {
        assert($node instanceof DOMElement);
        $meta[$node->getAttribute('property') . $node->getAttribute('name')] = $node->getAttribute('content');
    }
    $description = $page->filter('meta[name="description"]')->attr('content');

    expect($description)->toContain($described)
        ->and($meta['og:image:alt'])->not->toBeEmpty()
        ->and(array_diff_key($meta, [
            'og:image:alt' => true,
        ]))->toBe([
            'og:type' => 'website',
            'og:site_name' => 'Guillaume Erpeldinger',
            'og:title' => 'Guillaume Erpeldinger',
            'og:description' => $description,
            'og:url' => "http://localhost/{$locale}/",
            'og:locale' => $language,
            'og:locale:alternate' => $other,
            'og:image' => "http://localhost/images/share-{$locale}.jpg",
            'og:image:width' => '1200',
            'og:image:height' => '630',
            'twitter:card' => 'summary_large_image',
        ]);
})->with([
    'fr' => ['fr', 'développeur web', 'fr_FR', 'en_GB'],
    'en' => ['en', 'web developer', 'en_GB', 'fr_FR'],
]);

it('gives the browser tab its icon, from files that exist', function (): void {
    $icons = homePage(static::createClient(), 'en')->filter('link[rel="icon"], link[rel="apple-touch-icon"]');
    $files = $icons->each(static fn (Crawler $icon): string => (string) $icon->attr('href'));

    expect($files)->toBe(['/favicon.ico', '/favicon.svg', '/apple-touch-icon.png']);
    foreach ($files as $file) {
        expect(dirname(__DIR__, 3) . '/public' . $file)->toBeFile();
    }
});

it('loads the app entry and hands the page to the game controller', function (): void {
    $crawler = homePage(static::createClient(), 'en');

    expect($crawler->filter('script[type="module"][src="/build/assets/app-4f3a9c1e.js"]')->count())->toBe(1)
        ->and($crawler->filter('main[data-controller="game"]')->count())->toBe(1);
});

it('renders the static tier\'s message in the HTML, for the bundle to hide', function (string $locale, string $message): void {
    $crawler = homePage(static::createClient(), $locale);
    $notice = $crawler->filter('main[data-controller="game"] > p.notice[data-game-target="fallback"]');

    expect($notice->count())->toBe(1)
        ->and($notice->text())->toContain($message)
        ->and($notice->attr('hidden'))->toBeNull()
        ->and($notice->attr('style'))->toBeNull()
        ->and($crawler->filter('script:not([src])')->count())->toBe(0)
        ->and($crawler->filter('style')->count())->toBe(0);
})->with([
    'fr' => ['fr', 'sac de riz'],
    'en' => ['en', 'bag of rice'],
]);

it('restricts the route to exactly the enabled locales', function (): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    /** @var list<string> $locales */
    $locales = $client->getContainer()->getParameter('kernel.enabled_locales');

    expect($client->getContainer()->getParameter('app.locales_pattern'))->toBe(implode('|', $locales));
});

it('answers 404 for a language the site does not have', function (string $path): void {
    /** @var KernelBrowser $client */
    $client = static::createClient();
    $client->request('GET', $path);

    expect($client->getResponse()->getStatusCode())->toBe(404);
})->with(['/de/', '/it/', '/english/']);

it('reads the name as real text, a span per letter and two for an i', function (string $locale): void {
    $crawler = homePage(static::createClient(), $locale);
    $h1 = $crawler->filter('h1');
    $pieces = $h1->filter('[data-physics]')->each(static fn (Crawler $piece): string => $piece->text());

    expect($h1->text())->toBe('Guillaume Erpeldinger')
        ->and($h1->attr('data-name'))->not->toBeNull()
        ->and($h1->attr('aria-label'))->toBeNull()
        ->and($h1->filter('[aria-hidden]')->count())->toBe(0)
        ->and($pieces)->toBe(['G', 'u', 'i', '', 'l', 'l', 'a', 'u', 'm', 'e', 'E', 'r', 'p', 'e', 'l', 'd', 'i', '', 'n', 'g', 'e', 'r'])
        ->and($h1->filter('[data-shape="round"]')->each(static fn (Crawler $dot): string => $dot->text()))->toBe(['', '']);
})->with(['fr', 'en']);

it('writes the role a span per word and per letter, whose words are whole pieces for the script to split', function (string $locale, array $words, int $letters): void {
    $role = homePage(static::createClient(), $locale)->filter('main [data-split]');

    expect($role->each(static fn (Crawler $word): string => $word->text()))->toBe($words)
        ->and($role->each(static fn (Crawler $word): bool => $word->attr('data-split') === $word->attr('data-physics')))->toBe([true, true])
        ->and($role->filter('span > span')->each(static fn (Crawler $letter): int => mb_strlen($letter->text())))->toBe(array_fill(0, $letters, 1))
        ->and($role->filter('span > [data-physics]')->count())->toBe(0);
})->with([
    'fr' => ['fr', ['Développeur', 'web'], 14],
    'en' => ['en', ['Web', 'developer'], 12],
]);

it('shows every piece of content, in each language', function (string $locale, array $texts): void {
    $crawler = homePage(static::createClient(), $locale);
    $page = $crawler->filter('body')->text();

    foreach ($texts as $text) {
        expect($page)->toContain($text);
    }
})->with([
    'fr' => ['fr', [
        'Guillaume Erpeldinger', 'Développeur web',
        'Le chantier, en direct', 'Bombes', 'Tornades', 'Lancers', 'Réparations',
    ]],
    'en' => ['en', [
        'Guillaume Erpeldinger', 'Web developer',
        'The site, live', 'Bombs', 'Tornadoes', 'Throws', 'Repairs',
    ]],
]);

it('links to LinkedIn, GitHub and the contact page from a navigation, three pieces with a name each', function (string $locale, array $names): void {
    $cards = homePage(static::createClient(), $locale)->filter('main nav a[data-physics="link"]');

    expect($cards->each(static fn (Crawler $card): string => $card->text()))->toBe($names)
        ->and($cards->filter('svg[aria-hidden="true"]')->count())->toBe(3)
        ->and($cards->each(static fn (Crawler $card): ?string => $card->attr('href')))->toBe([
            'https://www.linkedin.com/in/guillaumeerpeldinger/',
            'https://github.com/GErpeldinger',
            "/{$locale}/contact",
        ]);
})->with([
    'fr' => ['fr', ['LinkedIn', 'GitHub', 'M’écrire']],
    'en' => ['en', ['LinkedIn', 'GitHub', 'Write to me']],
]);

it('puts the legal notice outside what the game moves, before the tools', function (string $locale, string $label): void {
    $notice = homePage(static::createClient(), $locale)->filter('.scene > footer');

    expect($notice->text())->toBe($label)
        ->and($notice->filter('a')->attr('href'))->toBe("/{$locale}/legal")
        ->and($notice->filter('[data-physics]')->count())->toBe(0)
        ->and($notice->filter('a[data-out-of-play]')->count())->toBe(1)
        // Then which version the page is, on the same road, and the tools.
        ->and($notice->nextAll()->each(static fn (Crawler $next): ?string => $next->attr('class')))->toBe(['version', 'dock']);
})->with([
    'fr' => ['fr', 'Mentions légales'],
    'en' => ['en', 'Legal notice'],
]);

it('offers the dock as five labelled buttons, Grab pressed first, outside the game root', function (string $locale, array $labels): void {
    $crawler = homePage(static::createClient(), $locale);
    $dock = $crawler->filter('aside.dock');
    $buttons = $dock->filter('button');
    $pressed = $buttons->each(static fn (Crawler $button): ?string => $button->attr('aria-pressed'));
    $tools = $dock->filter('[data-dock-target="tool"]')->each(static fn (Crawler $button): ?string => $button->attr('data-dock-tool-param'));
    $names = $dock->filter('button > .u-visually-hidden')->each(static fn (Crawler $name): string => $name->text());

    expect($dock->count())->toBe(1)
        ->and($crawler->filter('main .dock')->count())->toBe(0)
        ->and($dock->attr('data-controller'))->toBe('dock')
        ->and($dock->attr('aria-label'))->toBe($labels[0])
        ->and($names)->toBe(array_slice($labels, 1))
        ->and($pressed)->toBe(['true', 'false', 'false', 'false', null])
        ->and($tools)->toBe(['grab', 'bomb', 'tornado'])
        ->and($dock->filter('svg[aria-hidden="true"]')->count())->toBe(5);
})->with([
    'fr' => ['fr', ['Outils', 'Attraper', 'Bombe', 'Tornade', 'Apesanteur', 'Reconstruire']],
    'en' => ['en', ['Tools', 'Grab', 'Bomb', 'Tornado', 'Zero gravity', 'Rebuild']],
]);

it('presents the live board as a titled section of four counters and the visitors online', function (string $locale): void {
    $crawler = homePage(static::createClient(), $locale);
    $board = $crawler->filter('section[data-controller="board"]');

    expect($board->count())->toBe(1)
        // Out of the game's root, which shakes: it is scenery.
        ->and($crawler->filter('main section')->count())->toBe(0)
        ->and($board->attr('aria-labelledby'))->toBe('board-title')
        ->and($board->filter('h2')->attr('id'))->toBe('board-title')
        ->and($board->filter('dl > div > dt')->count())->toBe(5)
        ->and($board->filter('dl > div > dd')->count())->toBe(5);
})->with(['fr', 'en']);

it('writes the totals in the page, grouped as the language does', function (string $locale, string $throws): void {
    $client = static::createClient();
    $counters = counters(static::getContainer());
    $counters->add([
        'bombs' => 7,
        'throws' => 12_345,
    ]);
    $totals = homePage($client, $locale)->filter('section dd[data-board-target="total"]');

    expect($totals->each(static fn (Crawler $total): array => [
        $total->attr('data-action-name'), $total->attr('data-total'), $total->text(),
    ]))->toBe([
        ['bombs', '7', '7'],
        ['tornadoes', '0', '0'],
        ['throws', '12345', $throws],
        ['repairs', '0', '0'],
    ]);
})->with([
    'fr' => ['fr', "12\u{202F}345"],
    'en' => ['en', '12,345'],
]);

it('shows the same totals on the power line, to who sees it only', function (): void {
    $client = static::createClient();
    counters(static::getContainer())->add([
        'throws' => 12_345,
    ]);
    $figures = homePage($client, 'en')->filter('section [aria-hidden="true"] > .figure');

    expect($figures->each(static fn (Crawler $figure): array => [
        $figure->attr('data-figure'), $figure->filter('svg')->count(), $figure->filter('[data-board-target="total"]')->text(),
    ]))->toBe([
        ['bombs', 1, '0'],
        ['tornadoes', 1, '0'],
        ['throws', 1, '12,345'],
        ['repairs', 1, '0'],
    ]);
});

it('has a button on the electricity box, that shows and describes the totals', function (string $locale, string $name): void {
    $page = homePage(static::createClient(), $locale);
    $board = $page->filter('section[data-controller="board"]');
    $button = $board->filter('button[data-meter="electricity"]');

    expect($button->text())->toBe($name)
        ->and($button->attr('data-action'))->toBe('board#read')
        ->and($button->attr('aria-describedby'))->toBe('board-totals')
        ->and($button->attr('data-out-of-play'))->not->toBeNull()
        ->and($board->filter('dl#board-totals dd')->count())->toBe(4)
        ->and($page->filter('footer.legal[data-meter="water"]')->count())->toBe(1);
})->with([
    'fr' => ['fr', 'Montrer les compteurs sur la ligne électrique'],
    'en' => ['en', 'Show the counters on the power line'],
]);

it('has a button over the birds, hidden until they come, and the words it will have', function (string $locale, string $alone, string $several): void {
    $board = homePage(static::createClient(), $locale)->filter('section[data-controller="board"]');
    $birds = $board->filter('button[data-birds][data-board-target="birds"]');

    expect($birds->attr('hidden'))->not->toBeNull()
        ->and($birds->filter('[data-board-target="words"]')->count())->toBe(1)
        ->and($board->attr('data-board-alone-value'))->toBe($alone)
        ->and($board->attr('data-board-several-value'))->toBe($several);
})->with([
    'fr' => ['fr', "Un visiteur en ce moment\u{A0}: toi", '%count% visiteurs en ce moment, dont toi'],
    'en' => ['en', 'One visitor right now: you', '%count% visitors right now, you included'],
]);

it('says that a counter without a value has none, and shows a dash', function (string $locale, string $spoken): void {
    $client = static::createClient();
    counters(static::getContainer(), emptyDatabase('/nowhere/app.sqlite'));
    $counter = homePage($client, $locale)->filter('section dd[data-board-target="online"]');

    expect($counter->filter('[aria-hidden="true"]')->text())->toBe('—')
        ->and($counter->filter('.u-visually-hidden')->text())->toBe($spoken);
})->with([
    'fr' => ['fr', 'pas encore de valeur'],
    'en' => ['en', 'no value yet'],
]);

it('shows the page without its totals when the storage cannot answer', function (Closure $storage): void {
    // The lock lasts as long as its connection.
    /** @var array{string, ?PDO} $answer */
    $answer = $storage();
    [$file, $lock] = $answer;
    $client = static::createClient();
    counters(static::getContainer(), emptyDatabase($file));
    $crawler = homePage($client, 'en');
    $totals = $crawler->filter('section dd[data-board-target="total"]');

    expect($crawler->filter('h1')->text())->toBe('Guillaume Erpeldinger')
        ->and($totals->count())->toBe(4)
        ->and($totals->attr('data-total'))->toBeNull()
        ->and($totals->filter('.u-visually-hidden')->text())->toBe('no value yet');
})->with([
    'no volume' => [
        static fn (): array => ['/nowhere/app.sqlite', null],
    ],
    'no table, after a failed migration' => [
        static fn (): array => [':memory:', null],
    ],
    'locked by another worker' => [static function (): array {
        $file = (string) tempnam(sys_get_temp_dir(), 'counts');
        // With its tables: only the lock keeps the totals off the page.
        database($file);
        $lock = new PDO('sqlite:' . $file);
        $lock->exec('BEGIN EXCLUSIVE');

        return [$file, $lock];
    }],
]);

it('leaves the visitors online to the script, which follows the hub', function (string $locale, string $label): void {
    $online = homePage(static::createClient(), $locale)->filter('section dd[data-board-target="online"]');

    expect($online->previousAll()->text())->toBe($label)
        ->and($online->html())->toStartWith('<span aria-hidden="true">—</span>');
})->with([
    'fr' => ['fr', 'En ligne'],
    'en' => ['en', 'Online'],
]);

it('tells the board where its totals come from', function (): void {
    $board = homePage(static::createClient(), 'en')->filter('section[data-controller="board"]');

    expect($board->attr('data-board-url-value'))->toBe('/counts')
        ->and($board->attr('data-board-stream-value'))->toBe('/.well-known/mercure?match=board')
        ->and($board->attr('data-action'))->toBe('game:started@window->board#start game:stopped@window->board#stop visibilitychange@document->board#send pointermove@window->board#point pointerdown@window->board#point');
});

it('uses only known physics values, and properties only on bodies', function (string $locale): void {
    $crawler = homePage(static::createClient(), $locale);
    // The engine's own table (assets/game/physics/kinds.json) is the vocabulary.
    /** @var array{kinds: array<string, mixed>, densities: array<string, float>} $table */
    $table = json_decode((string) file_get_contents(__DIR__ . '/../../../assets/game/physics/kinds.json'), true, flags: \JSON_THROW_ON_ERROR);
    $kinds = array_keys($table['kinds']);
    $properties = [
        'data-grabbable' => ['true', 'false'],
        'data-hangable' => ['true', 'false'],
        'data-breakable' => ['true', 'false'],
        'data-weight' => array_keys($table['densities']),
        'data-shape' => ['round'],
    ];

    $bodies = $crawler->filter('[data-physics]')->each(static fn (Crawler $body): Crawler => $body);
    expect($bodies)->not->toBeEmpty();

    foreach ($bodies as $body) {
        expect($body->attr('data-physics'))->toBeIn($kinds);
        foreach ($properties as $name => $allowed) {
            if ($body->attr($name) !== null) {
                expect($body->attr($name))->toBeIn($allowed);
            }
        }
    }

    foreach (array_keys($properties) as $name) {
        expect($crawler->filter("[{$name}]:not([data-physics])")->count())->toBe(0, "{$name} outside a body");
    }
})->with(['fr', 'en']);

it('marks the letters, the links and the words as bodies', function (): void {
    $crawler = homePage(static::createClient(), 'en');

    expect($crawler->filter('h1 [data-physics="letter"]')->count())->toBe(18)
        ->and($crawler->filter('nav a[data-physics="link"]')->count())->toBe(3)
        ->and($crawler->filter('main [data-physics="block"]')->count())->toBe(6);
});

it('marks no more text than the hologram can dim behind', function (string $locale): void {
    $source = (string) file_get_contents(dirname(__DIR__, 3) . '/assets/game/hologram/page_text.ts');
    preg_match('/^const BOXES = (\d+);$/m', $source, $boxes);

    expect(homePage(static::createClient(), $locale)->filter('[data-quiet]')->count())
        ->toBeGreaterThan(0)
        ->toBeLessThanOrEqual((int) ($boxes[1] ?? 0));
})->with(['fr', 'en']);

it('hands the game the lines of the page language', function (string $locale, array $expected, string $run): void {
    $crawler = homePage(static::createClient(), $locale);

    /** @var array{locale: string, pools: array<string, list<string>>} $lines */
    $lines = json_decode((string) $crawler->filter('main[data-controller="game"]')->attr('data-game-lines-value'), true, flags: JSON_THROW_ON_ERROR);

    // The test lines come on top of the real catalogue: check them and one real pool.
    expect($lines['locale'])->toBe($locale)
        ->and($lines['pools'])->toMatchArray($expected)
        ->and($lines['pools']['run'][0])->toBe($run);
})->with([
    'fr' => [
        'fr', [
            'test' => ['Une ligne de test', 'Une autre'],
            'single' => ['Une seule'],
        ], 'AU SECOURS !'],
    'en' => [
        'en', [
            'test' => ['A test line', 'Another'],
            'single' => ['Just one'],
        ], 'HELP!'],
]);

it('renders the sky of the moment, behind the content, and hands the client the changes to come', function (): void {
    $crawler = homePage(static::createClient(), 'en');
    $html = $crawler->filter('html');

    expect(TimeOfDay::tryFrom((string) $html->attr('data-time-of-day')))->not->toBeNull()
        ->and($html->attr('data-controller'))->toBe('sky')
        ->and(json_decode((string) $html->attr('data-sky-changes-value'), true, flags: JSON_THROW_ON_ERROR))->toHaveCount(4)
        ->and($crawler->filter('.backdrop[aria-hidden="true"] .sky')->count())->toBe(1);
});

it('has a reason ready for each version of the page, in each language', function (string $locale): void {
    $notice = homePage(static::createClient(), $locale)->filter('[data-version]');

    expect($notice->attr('hidden'))->not->toBeNull()
        ->and($notice->filter('p[data-for]')->each(static fn (Crawler $reason): ?string => $reason->attr('data-for')))
        // Those of StillCause (assets/game/events/game_events.ts), then the version he asked for himself.
        ->toBe(['slow', 'slow', 'asked', 'card', 'card', 'webgl', 'webgl', 'failed', 'failed', 'chosen', 'chosen'])
        ->and($notice->filter('a')->each(static fn (Crawler $link): ?string => $link->attr('href')))
        ->toBe(["/{$locale}/?version=full", "/{$locale}/?version=light"]);
})->with(['fr', 'en']);
