<?php

declare(strict_types=1);

namespace App\Contact\Service;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Mailer\Exception\InvalidArgumentException;
use Symfony\Component\Mailer\Transport\Dsn;
use Symfony\Component\Mailer\Transport\TransportFactoryInterface;
use Symfony\Component\Mailer\Transport\TransportInterface;

/**
 * Gives every smtp:// and smtps:// address the transport with a deadline. Its priority, in
 * config/services.yaml, puts it before Symfony's own.
 */
final readonly class SmtpTransportFactory implements TransportFactoryInterface
{
    public function __construct(
        #[Autowire(param: 'app.mail_deadline')]
        private int $deadline,
    ) {
    }

    #[\Override]
    public function create(Dsn $dsn): TransportInterface
    {
        if ($dsn->getScheme() === 'smtp' && $dsn->getUser() !== null) {
            throw new InvalidArgumentException('A mail server that asks for a password needs smtps://.');
        }

        return new SmtpTransport($dsn, $this->deadline);
    }

    #[\Override]
    public function supports(Dsn $dsn): bool
    {
        return in_array($dsn->getScheme(), ['smtp', 'smtps'], true);
    }
}
