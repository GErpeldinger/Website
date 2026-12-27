<?php

declare(strict_types=1);

namespace App\Contact\Enum;

/**
 * Why a message that is well written doesn't leave. The value is the key of what the visitor is told.
 */
enum Refusal: string
{
    case TooManyFromOne = 'contact.error.too_many';
    case TooManyToday = 'contact.error.full';
    case NotSent = 'contact.error.not_sent';
}
