<?php

declare(strict_types=1);

namespace App\Page\Twig;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Twig\Attribute\AsTwigFunction;

/**
 * The monkey's handwriting on the error pages: the painted words come from the translations, drawn
 * one stroke a letter. No font does it: the pages load the site's only.
 */
final readonly class HandwritingExtension
{
    // The letters stand on 14 units, 2.6 apart. The tests cover the constants, which run no line.
    private const int CAP_HEIGHT = 14; // @pest-mutate-ignore

    private const float GAP = 2.6; // @pest-mutate-ignore

    // No two letters sit quite the same: how far each one hops, and tilts.
    private const array HOPS = [0, -0.5, 0.4, -0.2, 0.6]; // @pest-mutate-ignore

    private const array TILTS = [0, -3, 2, -1.5, 3, 1]; // @pest-mutate-ignore

    /**
     * @param array<array-key, array{float, string}>  $letters
     * @param array<array-key, array{string, string}> $accented
     */
    public function __construct(
        #[Autowire(param: 'app.handwriting.letters')]
        private array $letters,
        #[Autowire(param: 'app.handwriting.accented')]
        private array $accented,
    ) {
    }

    /**
     * The strokes of a text, one line a row. The template gives them their ink and their width.
     *
     * @param float $x       the left of the lines, or their middle when centred
     * @param float $y       the top of the first line
     * @param float $height  of a capital
     * @param float $lead    from the top of a line to the next
     * @param float $longest the width no line may pass: all the lettering shrinks to it
     *
     * @throws \InvalidArgumentException when a character has no drawing: the image is then not built
     */
    #[AsTwigFunction(name: 'handwriting', isSafe: ['html'])] // @pest-mutate-ignore: RemoveArrayItem
    public function handwriting(
        string $text,
        float $x,
        float $y,
        float $height,
        float $lead,
        bool $centred = false,
        float $longest = \INF,
    ): string {
        $lines = array_map($this->line(...), explode("\n", mb_strtoupper($text)));
        $scale = min($height / self::CAP_HEIGHT, $longest / max(1, ...array_column($lines, 'width')));

        $svg = '';
        foreach ($lines as $row => ['width' => $width, 'strokes' => $strokes]) {
            $svg .= sprintf(
                '<g transform="translate(%s %s)scale(%s)">%s</g>',
                round($centred ? $x - $width * $scale / 2 : $x, 1),
                round($y + $row * $lead, 1),
                round($scale, 3),
                $strokes,
            );
        }

        return $svg;
    }

    /**
     * @return array{width: float, strokes: string}
     */
    private function line(string $characters): array
    {
        $end = -self::GAP;
        $strokes = '';
        foreach (mb_str_split($characters) as $index => $character) {
            [$width, $stroke] = $this->letter($character);
            $start = $end + self::GAP;
            $end = $start + $width;
            $strokes .= sprintf(
                '<path d="%s" transform="translate(%s %s)rotate(%s)"/>',
                $stroke,
                round($start, 1),
                self::HOPS[$index % count(self::HOPS)],
                self::TILTS[$index % count(self::TILTS)],
            );
        }

        return [
            'width' => $end,
            'strokes' => $strokes,
        ];
    }

    /**
     * @return array{float, string} its width and its stroke
     */
    private function letter(string $character): array
    {
        [$base, $mark] = $this->accented[$character] ?? [$character, ''];
        [$width, $stroke] = $this->letters[$base]
            ?? throw new \InvalidArgumentException("The monkey can't write \"{$character}\".");

        return [$width, $stroke . $mark];
    }
}
