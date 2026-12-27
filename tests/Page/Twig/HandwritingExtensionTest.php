<?php

declare(strict_types=1);

use App\Page\Twig\HandwritingExtension;

covers(HandwritingExtension::class);

const I = 'M1 0l.2 14';

/**
 * Letters are 2.6 apart.
 */
function monkeyPen(): HandwritingExtension
{
    return new HandwritingExtension([
        ' ' => [4.6, ''],
        'I' => [2.0, I],
        'L' => [7.4, 'M1 0v14l6.6-.4'],
        'O' => [2.03, 'M5 0Z'],
    ], [
        'Ì' => ['I', 'M3-2l2-2'],
    ]);
}

it('draws a letter where it is told, at the height it is told', function (): void {
    expect(monkeyPen()->handwriting('I', 10.26, 20.26, 28, 40))
        ->toBe('<g transform="translate(10.3 20.3)scale(2)"><path d="' . I . '" transform="translate(0 0)rotate(0)"/></g>');
});

it('writes in capitals, each letter a little off the one before', function (): void {
    $svg = monkeyPen()->handwriting('iiiiiii', 0, 0, 14, 0);

    preg_match_all('/transform="(translate\([^"]+\)rotate[^"]+)"/', $svg, $places);
    expect($places[1])->toBe([
        'translate(0 0)rotate(0)',
        'translate(4.6 -0.5)rotate(-3)',
        'translate(9.2 0.4)rotate(2)',
        'translate(13.8 -0.2)rotate(-1.5)',
        'translate(18.4 0.6)rotate(3)',
        'translate(23 0)rotate(1)',
        'translate(27.6 -0.5)rotate(0)',
    ]);
});

/**
 * @return list<string> where each line starts, and its scale
 */
function lines(string $svg): array
{
    preg_match_all('/<g transform="([^"]+)"/', $svg, $lines);

    return $lines[1];
}

it('puts one line under the other', function (): void {
    expect(lines(monkeyPen()->handwriting("I\nL\nI", 5, 10, 14, 20.26)))
        ->toBe(['translate(5 10)scale(1)', 'translate(5 30.3)scale(1)', 'translate(5 50.5)scale(1)']);
});

it('centres each line on its own width', function (): void {
    expect(lines(monkeyPen()->handwriting("I\nLL", 100, 0, 28, 10, centred: true)))
        ->toBe(['translate(98 0)scale(2)', 'translate(82.6 10)scale(2)']);
});

it('shrinks every line for the longest to fit, and never enlarges', function (): void {
    $pen = monkeyPen();

    expect(lines($pen->handwriting("I\nLL", 0, 0, 14, 10, longest: 8.7)))
        ->toBe(['translate(0 0)scale(0.5)', 'translate(0 10)scale(0.5)'])
        ->and(lines($pen->handwriting('LL', 0, 0, 14, 10, longest: 6)))->toBe(['translate(0 0)scale(0.345)'])
        ->and(lines($pen->handwriting('LL', 0, 0, 14, 10, longest: 100)))->toBe(['translate(0 0)scale(1)'])
        ->and(lines($pen->handwriting('', 0, 0, 14, 10, longest: 1.5)))->toBe(['translate(0 0)scale(1)']);
});

it('leaves room for a space', function (): void {
    expect(monkeyPen()->handwriting('I I', 0, 0, 14, 0))
        ->toContain('<path d="' . I . '" transform="translate(11.8 0.4)rotate(2)"/>');
});

it('places a letter to a tenth of a unit', function (): void {
    expect(monkeyPen()->handwriting('OI', 0, 0, 14, 0))
        ->toContain('<path d="' . I . '" transform="translate(4.6 -0.5)rotate(-3)"/>');
});

it('puts its mark over an accented letter', function (): void {
    expect(monkeyPen()->handwriting('ì', 0, 0, 14, 0))
        ->toContain('<path d="' . I . 'M3-2l2-2" transform="translate(0 0)rotate(0)"/>');
});

it('refuses a character it has no drawing for', function (): void {
    monkeyPen()->handwriting('I ~', 0, 0, 14, 0);
})->throws(InvalidArgumentException::class, 'The monkey can\'t write "~".');
