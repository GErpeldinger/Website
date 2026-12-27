<?php

declare(strict_types=1);

use App\Contact\Service\SmtpTransport;
use Symfony\Component\Mailer\Envelope;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\Transport\Dsn;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\RawMessage;
use Symfony\Component\Process\Process;

covers(SmtpTransport::class);

/**
 * Sends one message to a mail server of its own (tests/Fixtures/smtp.php).
 *
 * @param list<string> $server how it answers
 *
 * @return array{TransportException|null, string} what went wrong, and what the server heard
 */
function smtp(string $message = 'Hi', array $server = ['0'], string $scheme = 'smtp', int $deadline = 5): array
{
    $process = new Process([PHP_BINARY, 'tests/Fixtures/smtp.php', '127.0.0.1:0', ...$server]);
    $process->start();
    $process->waitUntil(static fn (string $type, string $said): bool => str_contains($said, "\n"));
    $port = (int) ltrim($process->getIncrementalOutput(), ':');
    $transport = new SmtpTransport(new Dsn($scheme, '127.0.0.1', 'site@example.com', 'p%ss word', $port), $deadline);
    $failure = null;

    try {
        $transport->send(new RawMessage($message), new Envelope(new Address('site@example.com'), [new Address('owner@example.com')]));
    } catch (TransportException $failure) {
    }

    $process->wait();

    return [$failure, $process->getIncrementalOutput()];
}

it('hands the whole message to the server, signed in', function (): void {
    $long = str_repeat(str_repeat('a', 70) . "\r\n", 2000);

    expect(smtp("Subject: Hi\n\nOne\r\n.\r\nTwo\rThree\n{$long}"))->toBe([null, implode("\r\n", [
        'EHLO [127.0.0.1]',
        "AUTH PLAIN\r\n\0site@example.com\0p%ss word\nMAIL FROM:<site@example.com>",
        'RCPT TO:<owner@example.com>',
        'DATA',
        'Subject: Hi',
        '',
        'One',
        // Doubled, or it would end the message.
        '..',
        'Two',
        'Three',
        "{$long}.",
        "QUIT\r\n",
    ])]);
});

it('says why the server refused, with its code', function (string $code, string $command): void {
    [$failure] = smtp(server: ['0', $code, $command]);

    expect($failure?->getCode())->toBe((int) $code)
        // Its own words may quote the visitor.
        ->and($failure?->getMessage())->not->toBe('')
        ->and($failure?->getMessage())->not->toContain('visitor');
})->with([
    'the password' => ['535', 'AUTH'],
    'the recipient' => ['550', 'RCPT'],
    'for now' => ['400', 'RCPT'],
    'the message' => ['552', '.'],
]);

it('gives curl’s code for an answer that is no refusal', function (): void {
    [$failure] = smtp(server: ['0', '399', 'RCPT']);

    expect($failure?->getCode())->toBe(CURLE_SEND_ERROR);
});

it('gives up at its deadline, however slowly the server goes on', function (array $server): void {
    $start = microtime(true);
    /** @var list<string> $server */
    [$failure] = smtp(server: $server, deadline: 1);

    expect($failure?->getCode())->toBe(CURLE_OPERATION_TIMEDOUT)
        ->and(microtime(true) - $start)->toBeLessThan(3);
})->with([
    'each answer is slow' => [['0.4']],
    'the last one never comes' => [['0', '0', '.']],
]);

it('sends nothing in clear when it was told to encrypt', function (): void {
    [$failure, $heard] = smtp(scheme: 'smtps');

    expect($failure?->getCode())->toBe(CURLE_SSL_CONNECT_ERROR)
        ->and($heard)->not->toContain('EHLO');
});

it('takes the usual port when there is none, and tells no secret', function (string $scheme, string $address): void {
    expect((string) new SmtpTransport(new Dsn($scheme, 'mail.example.com', 'site@example.com', 'secret'), 1))->toBe($address);
})->with([
    ['smtps', 'smtps://mail.example.com:465'],
    ['smtp', 'smtp://mail.example.com:25'],
]);
