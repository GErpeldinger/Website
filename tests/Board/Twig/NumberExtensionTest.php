<?php

declare(strict_types=1);

use App\Board\Twig\NumberExtension;
use Twig\Attribute\AsTwigFilter;

covers(NumberExtension::class);

it('offers grouped to the templates', function (): void {
    $attributes = new ReflectionMethod(NumberExtension::class, 'grouped')->getAttributes(AsTwigFilter::class);

    expect($attributes)->toHaveCount(1)
        ->and($attributes[0]->newInstance()->name)->toBe('grouped');
});

it('groups the digits as the language does', function (string $locale, string $expected): void {
    expect(new NumberExtension()->grouped(1_234_567, $locale))->toBe($expected);
})->with([
    'fr' => ['fr', "1\u{202F}234\u{202F}567"],
    'en' => ['en', '1,234,567'],
]);
