<?php

declare(strict_types=1);

namespace App\Board\Exception;

/**
 * The storage of the counters could not answer: unreachable, locked for too long, or in error.
 */
final class CountersUnavailable extends \RuntimeException
{
    public function __construct(\Throwable $cause)
    {
        parent::__construct($cause->getMessage(), previous: $cause);
    }
}
