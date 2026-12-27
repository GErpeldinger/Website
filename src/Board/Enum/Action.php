<?php

declare(strict_types=1);

namespace App\Board\Enum;

/**
 * What the live board counts. A value is the counter's name everywhere: in the database, in the
 * requests, on the hub and in the page. Renaming one starts it again from zero.
 *
 * `Counts` is so many of each: what a visitor did, or the totals.
 *
 * @phpstan-type Counts array<value-of<Action>, int>
 */
enum Action: string
{
    case Bomb = 'bombs';
    case Tornado = 'tornadoes';
    case Throw = 'throws';
    case Repair = 'repairs';
}
