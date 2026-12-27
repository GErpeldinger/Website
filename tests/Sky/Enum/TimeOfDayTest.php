<?php

declare(strict_types=1);

use App\Sky\Enum\TimeOfDay;

covers(TimeOfDay::class);

it('names the three skies as the stylesheet and the client read them', function (): void {
    expect(array_column(TimeOfDay::cases(), 'value'))->toBe(['night', 'dusk', 'day']);
});
