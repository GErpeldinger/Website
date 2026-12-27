<?php

declare(strict_types=1);

use App\Board\Action;

covers(Action::class);

it('names each counter as the page and the database know it', function (): void {
    expect(array_column(Action::cases(), 'value'))->toBe(['bombs', 'tornadoes', 'throws', 'repairs']);
});
