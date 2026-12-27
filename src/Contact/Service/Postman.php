<?php

declare(strict_types=1);

namespace App\Contact\Service;

use App\Contact\Form\ContactMessage;
use Psr\Log\LoggerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Mailer\Exception\ExceptionInterface as MailerException;
use Symfony\Component\Mailer\Transport;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\Email;
use Symfony\Component\Mime\Exception\ExceptionInterface as MimeException;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * Hands a visitor's message to the mail server, for the owner. Its settings come from the environment.
 */
final readonly class Postman
{
    /**
     * Starts each subject, in both languages: the owner tells the site's messages, and filters them.
     */
    private const string MARK = '[Site] ';

    public function __construct(
        // Not the mailer: settings that can't be read then fail one message, not the page.
        #[Autowire(service: 'mailer.transport_factory')]
        private Transport $transports,
        private TranslatorInterface $translator,
        private LoggerInterface $logger,
        #[Autowire(env: 'MAILER_DSN')]
        #[\SensitiveParameter]
        private string $server,
        #[Autowire(env: 'CONTACT_SENDER')]
        private string $sender,
        #[Autowire(env: 'CONTACT_RECIPIENT')]
        private string $recipient,
    ) {
    }

    /**
     * Whether the site has what it takes to send anything.
     */
    public function isReady(): bool
    {
        return ! in_array('', [$this->server, $this->sender, $this->recipient], true);
    }

    /**
     * @return bool whether the mail server said that it took it
     */
    public function deliver(ContactMessage $message): bool
    {
        try {
            $this->transports->fromString($this->server)->send(new Email()
                ->from($this->sender)
                ->to($this->recipient)
                // Never From: the visitor's domain doesn't let this server send in its name.
                ->replyTo(new Address($message->email, $message->name))
                ->subject(self::MARK . $message->subject)
                ->text($this->translator->trans('contact.mail.text', [
                    '%name%' => $message->name === '' ? '-' : $message->name,
                    '%email%' => $message->email,
                    '%message%' => $message->message,
                ])));
        } catch (MailerException|MimeException $exception) {
            // Not its message: it quotes the server, which may quote the addresses and the text.
            $this->logger->error('A contact message was not sent: {type}, code {code}.', [
                'type' => $exception::class,
                'code' => $exception->getCode(),
            ]);

            return false;
        }

        return true;
    }
}
