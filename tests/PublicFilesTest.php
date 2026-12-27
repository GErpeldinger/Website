<?php

declare(strict_types=1);

const PUBLIC_FOLDER = __DIR__ . '/../public';

it('draws the icon at the sizes the browsers ask for', function (): void {
    // An .ico holds the number of its pictures, then the width of each, 16 bytes apart.
    $ico = (string) file_get_contents(PUBLIC_FOLDER . '/favicon.ico');
    $apple = getimagesize(PUBLIC_FOLDER . '/apple-touch-icon.png');

    expect(ord($ico[4]))->toBe(2)
        ->and(ord($ico[6]))->toBe(16)
        ->and(ord($ico[22]))->toBe(32)
        ->and($apple === false ? null : [$apple[0], $apple[1]])->toBe([180, 180]);
});

it('has a picture for a shared link in each language, of the size it announces', function (string $locale): void {
    $file = PUBLIC_FOLDER . "/images/share-{$locale}.jpg";
    $picture = is_file($file) ? getimagesize($file) : false;

    expect($picture === false ? null : [$picture[0], $picture[1], $picture['mime']])->toBe([1200, 630, 'image/jpeg'])
        ->and(filesize($file))->toBeLessThan(300_000);
})->with(['fr', 'en']);

it('lets the robots read everything', function (): void {
    expect(file_get_contents(PUBLIC_FOLDER . '/robots.txt'))->toBe("User-agent: *\nAllow: /\n");
});
