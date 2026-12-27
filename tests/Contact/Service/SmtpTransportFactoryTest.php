<?php

declare(strict_types=1);

use App\Contact\Service\SmtpTransport;
use App\Contact\Service\SmtpTransportFactory;
use Symfony\Component\Mailer\Exception\InvalidArgumentException;
use Symfony\Component\Mailer\Transport;
use Symfony\Component\Mailer\Transport\Dsn;

covers(SmtpTransportFactory::class);

it('gives the site its transport for SMTP, before Symfony’s', function (string $dsn): void {
    expect(service('mailer.transport_factory', Transport::class)->fromString($dsn))->toBeInstanceOf(SmtpTransport::class);
})->with(['smtp://mailer:1025', 'smtps://site%40example.com:secret@mail.example.com']);

it('refuses to send a password in clear, and repeats none of it', function (): void {
    $create = static fn (): object => service(SmtpTransportFactory::class, SmtpTransportFactory::class)
        ->create(Dsn::fromString('smtp://site%40example.com:secret@mail.example.com:587'));

    expect($create)->toThrow(InvalidArgumentException::class, 'A mail server that asks for a password needs smtps://.');
});

it('leaves the others to Symfony', function (): void {
    expect(service(SmtpTransportFactory::class, SmtpTransportFactory::class)->supports(new Dsn('null', 'null')))->toBeFalse();
});
