<?php

declare(strict_types=1);

namespace App\Contact\Service;

use Psr\Clock\ClockInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * The moment the form was opened, carried by the form itself: signed, so that a robot can't make one
 * up, and the site has nothing to remember.
 */
final readonly class SignedTime
{
    public function __construct(
        private ClockInterface $clock,
        #[Autowire(param: 'kernel.secret')]
        #[\SensitiveParameter]
        private string $secret,
    ) {
    }

    public function now(): string
    {
        $time = $this->clock->now()->getTimestamp();

        return "{$time}-{$this->sign($time)}";
    }

    /**
     * @return int|null in seconds, null when the site didn't sign it
     */
    public function age(string $signed): ?int
    {
        // The cast stops at the hyphen. After a dot, it would read `.5e3` of a signature as a power of ten.
        $time = (int) $signed;

        return hash_equals("{$time}-{$this->sign($time)}", $signed) ? $this->clock->now()->getTimestamp() - $time : null;
    }

    private function sign(int $time): string
    {
        return hash_hmac('sha256', "contact {$time}", $this->secret);
    }
}
