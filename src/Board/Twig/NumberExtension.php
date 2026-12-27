<?php

declare(strict_types=1);

namespace App\Board\Twig;

use Twig\Attribute\AsTwigFilter;

final readonly class NumberExtension
{
    /**
     * A whole number with its digits grouped, as Intl.NumberFormat writes it in the browser.
     */
    #[AsTwigFilter(name: 'grouped')]
    public function grouped(int $number, string $locale): string
    {
        // `format` gives false for what is not a number, never for an int.
        return (string) new \NumberFormatter($locale, \NumberFormatter::DECIMAL)->format($number); // @pest-mutate-ignore: RemoveStringCast
    }
}
