<?php

declare(strict_types=1);

namespace App\Contact\Service;

use Symfony\Component\Mailer\Envelope;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mailer\SentMessage;
use Symfony\Component\Mailer\Transport\Dsn;
use Symfony\Component\Mailer\Transport\TransportInterface;
use Symfony\Component\Mime\Address;
use Symfony\Component\Mime\RawMessage;

/**
 * Sends a mail over SMTP within a deadline, whatever the server does. Symfony's own transport only
 * limits each of its answers, so a slow server could hold a PHP thread until PHP kills the page.
 */
final readonly class SmtpTransport implements TransportInterface
{
    public function __construct(
        private Dsn $dsn,
        private int $deadline,
    ) {
    }

    #[\Override]
    public function __toString(): string
    {
        $port = $this->dsn->getPort() ?? ($this->dsn->getScheme() === 'smtps' ? 465 : 25);

        return "{$this->dsn->getScheme()}://{$this->dsn->getHost()}:{$port}";
    }

    #[\Override]
    public function send(RawMessage $message, ?Envelope $envelope = null): SentMessage
    {
        $envelope ??= Envelope::create($message);
        $sent = new SentMessage($message, $envelope);
        // SMTP ends its lines this way, a message may not.
        $unsent = str_replace(["\r\n", "\r", "\n"], ["\n", "\n", "\r\n"], $sent->toString());

        $curl = curl_init();
        curl_setopt_array($curl, [
            // The path is the name given in EHLO, the one Symfony gives.
            CURLOPT_URL => "{$this}/%5B127.0.0.1%5D",
            CURLOPT_USERNAME => $this->dsn->getUser(),
            CURLOPT_PASSWORD => $this->dsn->getPassword(),
            CURLOPT_TIMEOUT => $this->deadline,
            // Without it, curl waits for a name lookup that hangs, past the deadline. Only a DNS server
            // that says nothing shows it: deploy/contact-test.sh has one.
            CURLOPT_QUICK_EXIT => true, // @pest-mutate-ignore: RemoveArrayItem,TrueToFalse
            CURLOPT_MAIL_FROM => $envelope->getSender()->getEncodedAddress(),
            CURLOPT_MAIL_RCPT => array_map(static fn (Address $to): string => $to->getEncodedAddress(), $envelope->getRecipients()),
            CURLOPT_UPLOAD => true,
            CURLOPT_READFUNCTION => static function (\CurlHandle $curl, mixed $file, int $length) use (&$unsent): string {
                // PHP cuts a longer one by itself, so no test can tell.
                $chunk = substr($unsent, 0, $length); // @pest-mutate-ignore: UnwrapSubstr
                $unsent = substr($unsent, $length);

                return $chunk;
            },
        ]);
        curl_exec($curl);

        $error = curl_errno($curl);
        if ($error !== 0) {
            // The server's refusal, else curl's own code, which is under 100.
            $answer = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);

            throw new TransportException(curl_error($curl), $answer >= 400 ? $answer : $error);
        }

        return $sent;
    }
}
