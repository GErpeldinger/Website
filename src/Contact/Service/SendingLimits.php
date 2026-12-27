<?php

declare(strict_types=1);

namespace App\Contact\Service;

use App\Contact\Enum\Refusal;
use Symfony\Component\HttpFoundation\IpUtils;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

/**
 * How many tries an address has, and how many messages may leave the whole site.
 */
final readonly class SendingLimits
{
    public function __construct(
        private RateLimiterFactoryInterface $contactAddressLimiter,
        private RateLimiterFactoryInterface $contactSiteLimiter,
    ) {
    }

    /**
     * Counts one more try from this address, or says why the message can't leave.
     */
    public function refuse(string $address): ?Refusal
    {
        // An IPv6 client has a whole /64 to itself. An IPv4 address stays as it is.
        $network = IpUtils::anonymize($address, 0, 8);
        if (! $this->contactAddressLimiter->create($network)->consume()->isAccepted()) {
            return Refusal::TooManyFromOne;
        }

        return $this->contactSiteLimiter->create()->consume(0)->getRemainingTokens() > 0 ? null : Refusal::TooManyToday;
    }

    /**
     * Counts a message that left. Only then: a dead mail server must not use up the day. Messages sent
     * at the same time may go over by one for each other PHP thread, which is harmless.
     */
    public function countSent(): void
    {
        $this->contactSiteLimiter->create()->consume();
    }
}
