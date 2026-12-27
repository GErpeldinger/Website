<?php

declare(strict_types=1);

use App\Contact\Controller\ContactController;
use App\Contact\Form\ContactType;
use App\Contact\Service\Postman;
use App\Contact\Service\SendingLimits;
use Psr\Log\NullLogger;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\Clock\Clock;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\Clock\NativeClock;
use Symfony\Component\DependencyInjection\ContainerInterface;
use Symfony\Component\DomCrawler\Crawler;
use Symfony\Component\Mailer\Transport;
use Symfony\Component\Mime\Email;
use Symfony\Contracts\Translation\TranslatorInterface;

pest()->extend(WebTestCase::class);

covers(ContactController::class, ContactType::class);

beforeEach(fn () => Clock::set(new MockClock('2026-12-27 12:00:00')));
afterEach(fn () => Clock::set(new NativeClock()));

/**
 * @param mixed $client PHPStan can't see that Pest binds each test to the WebTestCase
 */
function browser(mixed $client): KernelBrowser
{
    assert($client instanceof KernelBrowser);
    // The limits are in memory: they must last from one request to the next.
    $client->disableReboot();

    return $client;
}

/**
 * Opens the form, fills it and sends it, as a browser without a script does.
 *
 * @param array<string, string> $typed
 * @param array<string, string> $server
 */
function write(KernelBrowser $client, array $typed = [], int $after = 10, string $locale = 'fr', array $server = []): Crawler
{
    $form = $client->request('GET', "/{$locale}/contact")->filter('main form')->form();
    Clock::get()->sleep($after);
    $fields = [];
    foreach ([
        'subject' => 'Une question',
        'message' => 'Bonjour.',
        'email' => 'visitor@example.org',
        'name' => 'Ada',
        ...$typed,
    ] as $field => $value) {
        $fields["contact[{$field}]"] = $value;
    }

    return $client->submit($form, $fields, $server);
}

/**
 * As many messages as leave in a day, from as few addresses as can send them.
 */
function writeAllDay(KernelBrowser $client): void
{
    foreach (range(0, 39) as $sending) {
        write($client, server: [
            'REMOTE_ADDR' => '203.0.113.' . intdiv($sending, 5),
        ]);
    }
}

/**
 * Gives the site of a test other settings for its mail.
 */
function mailSettings(mixed $container, string $server, string $recipient = 'owner@example.com'): void
{
    assert($container instanceof ContainerInterface);
    $container->set(Postman::class, new Postman(
        service('mailer.transport_factory', Transport::class),
        service('translator', TranslatorInterface::class),
        new NullLogger(),
        $server,
        'site@example.com',
        $recipient,
    ));
}

/**
 * @return list<Email> what left
 */
function mails(): array
{
    /** @var list<Email> */
    return WebTestCase::getMailerMessages();
}

/**
 * @return array<string, string|null> what the form holds, once shown again
 */
function kept(Crawler $page): array
{
    return [
        'subject' => $page->filter('#contact_subject')->attr('value'),
        'message' => $page->filter('textarea')->text(normalizeWhitespace: false),
        'email' => $page->filter('input[type="email"]')->attr('value'),
        'name' => $page->filter('#contact_name')->attr('value'),
    ];
}

const TYPED = [
    'subject' => 'Un <b>sujet</b>',
    'message' => "<b>Une ligne.</b>\n\nUne autre.",
    'email' => 'visitor@example.org',
    'name' => 'Ada',
];

it('shows a form with a label on each field, and sends nothing yet', function (string $locale, string $title, string $button): void {
    $client = browser(static::createClient());
    $page = $client->request('GET', "/{$locale}/contact");
    $shown = $page->filter('textarea, input:not([type="hidden"])');

    expect($client->getResponse()->getStatusCode())->toBe(200)
        ->and($page->filter('h1')->text())->toBe($title)
        ->and($page->filter('title')->text())->toBe("{$title} – Guillaume Erpeldinger")
        ->and($page->filter('main button')->text())->toBe($button)
        ->and($page->filter('form')->attr('method'))->toBe('post')
        ->and($page->filter('main label')->extract(['for']))->toBe($shown->extract(['id']))
        ->and($shown->count())->toBe(5)
        ->and($shown->first()->attr('name'))->toBe('contact[subject]')
        ->and($page->filter('.contact-trap input')->attr('name'))->toBe('contact[empty]')
        ->and($page->filter('[autofocus], [aria-invalid]')->count())->toBe(0)
        ->and(mails())->toBe([]);
})->with([
    'fr' => ['fr', 'M’écrire', 'Envoyer'],
    'en' => ['en', 'Write to me', 'Send'],
]);

it('sends the message to the owner, then leads to a page that can be reloaded', function (string $locale): void {
    $client = browser(static::createClient());
    write($client, TYPED, locale: $locale);
    $mails = mails();
    [$mail] = $mails;

    expect($client->getResponse()->getStatusCode())->toBe(303)
        ->and($client->getResponse()->headers->get('Location'))->toBe("/{$locale}/contact/sent")
        ->and($client->getResponse()->headers->getCookies())->toBe([])
        ->and($mails)->toHaveCount(1)
        ->and($mail->getSubject())->toBe('[Site] Un <b>sujet</b>')
        ->and($mail->getTo()[0]->toString())->toBe('owner@example.com')
        ->and($mail->getReplyTo()[0]->getAddress())->toBe('visitor@example.org')
        ->and($mail->getTextBody())->toContain("<b>Une ligne.</b>\n\nUne autre.");
})->with(['fr', 'en']);

it('ties a mistake to its field and gives back what was typed', function (): void {
    $client = browser(static::createClient());
    $page = write($client, [
        ...TYPED,
        'email' => 'visitor@',
    ]);
    $email = $page->filter('input[type="email"]');
    $described = explode(' ', (string) $email->attr('aria-describedby'));

    expect($client->getResponse()->getStatusCode())->toBe(422)
        ->and($page->filter('title')->text())->toStartWith("Erreur\u{A0}: M’écrire")
        ->and($email->attr('aria-invalid'))->toBe('true')
        ->and($email->attr('autofocus'))->not->toBeNull()
        ->and($described)->toBe(['contact_email_help', 'contact_email_error1'])
        ->and($page->filter('#contact_email_error1')->text())->toBe('Donnez une adresse e-mail complète, comme nom@example.com.')
        ->and(kept($page))->toBe([
            ...TYPED,
            'email' => 'visitor@',
        ])
        ->and(mails())->toBe([]);
});

it('refuses a filled hidden field in plain words, and takes the same message once it is empty', function (): void {
    $client = browser(static::createClient());
    $page = write($client, [
        ...TYPED,
        'empty' => 'https://example.com',
    ]);

    expect($client->getResponse()->getStatusCode())->toBe(422)
        ->and($page->filter('[role="alert"][autofocus]')->text())->toContain('un champ caché était rempli')
        ->and(kept($page))->toBe(TYPED)
        ->and(mails())->toBe([]);

    $client->submit($page->filter('main form')->form());

    expect($client->getResponse()->getStatusCode())->toBe(303)
        ->and(mails())->toHaveCount(1);
});

it('tells a visitor who was too quick, and takes the same message a little later', function (): void {
    $client = browser(static::createClient());
    $page = write($client, TYPED, after: 1);

    expect($client->getResponse()->getStatusCode())->toBe(422)
        ->and($page->filter('[role="alert"][autofocus]')->text())->toContain('pris pour un robot')
        ->and(kept($page))->toBe(TYPED)
        ->and(mails())->toBe([]);

    Clock::get()->sleep(2);
    $client->submit($page->filter('main form')->form());

    expect($client->getResponse()->getStatusCode())->toBe(303)
        ->and(mails())->toHaveCount(1);
});

it('refuses a form sent from another site', function (array $server): void {
    $client = browser(static::createClient());
    /** @var array<string, string> $server */
    $page = write($client, TYPED, server: $server);

    expect($client->getResponse()->getStatusCode())->toBe(422)
        ->and($page->filter('[role="alert"]')->text())->toContain('n’a pas reconnu sa propre page')
        ->and(kept($page))->toBe(TYPED)
        ->and(mails())->toBe([]);
})->with([
    'the browser says so' => [[
        'HTTP_SEC_FETCH_SITE' => 'cross-site',
    ]],
    'its origin says so' => [[
        'HTTP_ORIGIN' => 'https://example.com',
        'HTTP_REFERER' => 'https://example.com/',
    ]],
]);

it('tells who sent too many messages, and keeps the text', function (): void {
    $client = browser(static::createClient());
    foreach (range(1, 5) as $ignored) {
        write($client);
    }

    $page = write($client, TYPED);

    expect($client->getResponse()->getStatusCode())->toBe(429)
        ->and($page->filter('[role="alert"][autofocus]')->text())->toContain('Trop d’essais')
        ->and(kept($page))->toBe(TYPED);

    write($client, server: [
        'REMOTE_ADDR' => '203.0.113.9',
    ]);

    expect($client->getResponse()->getStatusCode())->toBe(303);
});

it('counts only what reaches the mail server', function (): void {
    $client = browser(static::createClient());
    foreach (range(1, 6) as $ignored) {
        write($client, [
            'message' => '',
        ]);
    }

    write($client);

    expect($client->getResponse()->getStatusCode())->toBe(303);
});

it('says that the site sent all it can today', function (): void {
    $client = browser(static::createClient());
    writeAllDay($client);

    $page = write($client, TYPED);

    expect($client->getResponse()->getStatusCode())->toBe(429)
        ->and($page->filter('[role="alert"]')->text())->toContain('en un jour')
        ->and(mails())->toHaveCount(40);
});

it('says that the message did not leave when the mail server is dead, and keeps the text', function (): void {
    $client = browser(static::createClient());
    mailSettings(static::getContainer(), 'smtp://127.0.0.1:1');
    $page = write($client, TYPED);

    expect($client->getResponse()->getStatusCode())->toBe(502)
        ->and($page->filter('[role="alert"][autofocus]')->text())->toContain('n’est peut-être pas parti')
        ->and(kept($page))->toBe(TYPED);
});

it('leaves the day’s messages to the others when the mail server takes none', function (): void {
    $client = browser(static::createClient());
    mailSettings(static::getContainer(), 'smtp://127.0.0.1:1');
    writeAllDay($client);

    $container = static::getContainer();
    assert($container instanceof ContainerInterface);
    // @phpstan-ignore symfonyContainer.privateService (the tests' container gives it)
    $limits = $container->get(SendingLimits::class);

    expect($client->getResponse()->getStatusCode())->toBe(502)
        ->and($limits->refuse('203.0.113.200'))->toBeNull();
});

it('still shows the form when the mail server’s setting can’t be read, and fails the message', function (): void {
    $before = $_SERVER['MAILER_DSN'];
    $_SERVER['MAILER_DSN'] = $_ENV['MAILER_DSN'] = 'ssl0.example.com:465';

    try {
        $client = browser(static::createClient());
        $page = write($client, TYPED);
    } finally {
        $_SERVER['MAILER_DSN'] = $_ENV['MAILER_DSN'] = $before;
    }

    expect($client->getResponse()->getStatusCode())->toBe(502)
        ->and(kept($page))->toBe(TYPED);
});

it('says that it can’t send when a setting is missing, whatever is sent to it', function (string $method): void {
    $client = browser(static::createClient());
    mailSettings(static::getContainer(), 'null://null', recipient: '');
    $page = $client->request($method, '/fr/contact', [
        'contact' => [
            ...TYPED,
            'empty' => 'https://example.com',
        ],
    ]);

    expect($client->getResponse()->getStatusCode())->toBe(503)
        ->and($page->filter('main')->text())->toContain('Le site ne peut pas envoyer de message pour l’instant.')
        ->and($page->filter('main a[href*="linkedin"]')->count())->toBe(1)
        ->and($page->filter('form')->count())->toBe(0);
})->with(['GET', 'POST']);

it('has an address in the site’s languages only, to read and to send', function (string $method, string $path, int $status): void {
    $client = browser(static::createClient());
    $client->request($method, $path);

    expect($client->getResponse()->getStatusCode())->toBe($status);
})->with([
    ['GET', '/de/contact', 404],
    ['DELETE', '/fr/contact', 405],
]);
