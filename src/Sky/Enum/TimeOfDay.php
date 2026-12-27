<?php

declare(strict_types=1);

namespace App\Sky\Enum;

/**
 * The three skies of the page. The values are its `data-time-of-day` attribute.
 */
enum TimeOfDay: string
{
    case Night = 'night';
    case Dusk = 'dusk';
    case Day = 'day';
}
