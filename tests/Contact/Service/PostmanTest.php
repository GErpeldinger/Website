<?php

declare(strict_types=1);

use App\Contact\Form\ContactMessage;
use App\Contact\Service\Postman;
use Psr\Log\NullLogger;
use Symfony\Component\ErrorHandler\BufferingLogger;
use Symfony\Component\Mailer\Envelope;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\Transport;
use Symfony\Component\Mailer\Transport\Dsn;
use Symfony\Component\Mailer\Transport\TransportFactoryInterface;
use Symfony\Component\Mailer\Transport\TransportInterface;
use Symfony\Component\Mime\Email;
use Symfony\Component\Mime\RawMessage;
use Symfony\Contracts\Translation\TranslatorInterface;

covers(Postman::class);

/**
 * @param Closure(Email): void $sent what the mail server does of it
 */
function postman(Closure $sent, ?BufferingLogger $log = null, string $server = 'smtp://example.com', string $sender = 'site@example.com', string $recipient = 'owner@example.com'): Postman
{
    $transport = new readonly class($sent) implements TransportInterface {
        /**
         * @param Closure(Email): void $sent
         */
        public function __construct(
            private Closure $sent,
        ) {
        }

        public function __toString(): string
        {
            return 'test';
        }

        public function send(RawMessage $message, ?Envelope $envelope = null): null
        {
            assert($message instanceof Email);
            ($this->sent)($message);

            return null;
        }
    };
    $factory = new readonly class($transport) implements TransportFactoryInterface {
        public function __construct(
            private TransportInterface $transport,
        ) {
        }

        public function create(Dsn $dsn): TransportInterface
        {
            return $this->transport;
        }

        public function supports(Dsn $dsn): bool
        {
            return $dsn->getHost() === 'example.com';
        }
    };

    return new Postman(new Transport([$factory]), service('translator', TranslatorInterface::class), $log ?? new NullLogger(), $server, $sender, $recipient);
}

function letter(string $message = 'Bonjour.', string $email = 'visitor@example.org', string $name = 'Ada', string $subject = 'Une question'): ContactMessage
{
    $letter = new ContactMessage();
    $letter->subject = $subject;
    $letter->message = $message;
    $letter->email = $email;
    $letter->name = $name;

    return $letter;
}

/**
 * @return array{bool, Email|null} what the postman says, and the mail that left
 */
function delivery(ContactMessage $letter): array
{
    $mail = null;
    $delivered = postman(static function (Email $sent) use (&$mail): void {
        $mail = $sent;
    })->deliver($letter);

    return [$delivered, $mail];
}

it('sends the message to the owner, from the site, to be answered to the visitor', function (): void {
    [$delivered, $mail] = delivery(letter("Une ligne.\n\nUne autre."));
    assert($mail instanceof Email);

    expect($delivered)->toBeTrue()
        ->and($mail->getFrom()[0]->toString())->toBe('site@example.com')
        ->and($mail->getTo()[0]->toString())->toBe('owner@example.com')
        ->and($mail->getReplyTo()[0]->toString())->toBe('"Ada" <visitor@example.org>')
        ->and($mail->getSubject())->toBe('[Site] Une question')
        ->and($mail->getTextBody())->toBe("Nom\u{A0}: Ada\nAdresse\u{A0}: visitor@example.org\n\nUne ligne.\n\nUne autre.")
        ->and($mail->getHtmlBody())->toBeNull()
        ->and($mail->toString())->toContain('Content-Type: text/plain; charset=utf-8');
});

it('says when the visitor gave no name', function (): void {
    [, $mail] = delivery(letter(name: ''));

    expect($mail?->getTextBody())->toStartWith("Nom\u{A0}: -\n")
        ->and($mail?->getReplyTo()[0]->toString())->toBe('visitor@example.org');
});

it('lets nothing that was typed become a header', function (): void {
    [, $mail] = delivery(letter("Hi\r\nBcc: a@example.org", name: "Eve\r\nBcc: b@example.org", subject: "Hi\r\nBcc: c@example.org"));
    [$headers] = explode("\r\n\r\n", (string) $mail?->toString(), 2);

    expect($headers)->not->toMatch('/^Bcc:/mi')
        ->and(substr_count($headers, "\r\nReply-To:"))->toBe(1)
        ->and(substr_count($headers, "\r\nSubject:"))->toBe(1);
});

it('is not ready while a setting is missing', function (string $server, string $sender, string $recipient, bool $ready): void {
    $postman = postman(static function (): void {}, null, $server, $sender, $recipient);

    expect($postman->isReady())->toBe($ready);
})->with([
    'everything' => ['smtp://example.com', 'site@example.com', 'owner@example.com', true],
    'no server' => ['', 'site@example.com', 'owner@example.com', false],
    'no sender' => ['smtp://example.com', '', 'owner@example.com', false],
    'no recipient' => ['smtp://example.com', 'site@example.com', '', false],
]);

it('says that it failed, with nothing in the log of what was typed or of the addresses', function (): void {
    $log = new BufferingLogger();
    $delivered = postman(static function (): void {
        throw new TransportException('550 owner@example.com refused "Une question" "Bonjour." of visitor@example.org', 550);
    }, $log)->deliver(letter());
    $lines = $log->cleanLogs();

    expect($delivered)->toBeFalse()
        ->and($lines)->toBe([['error', 'A contact message was not sent: {type}, code {code}.', [
            'type' => TransportException::class,
            'code' => 550,
        ]]]);
});

it('fails the message, not the page, when a setting is wrong', function (): void {
    $postman = postman(static function (): void {}, sender: 'not an address');

    expect($postman->deliver(letter()))->toBeFalse();
});
