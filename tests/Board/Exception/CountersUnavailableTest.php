<?php

declare(strict_types=1);

use App\Board\Exception\CountersUnavailable;

covers(CountersUnavailable::class);

it('says what the storage said, and keeps it', function (): void {
    $cause = new RuntimeException('disk I/O error');
    $unavailable = new CountersUnavailable($cause);

    expect($unavailable->getMessage())->toBe('disk I/O error')
        ->and($unavailable->getPrevious())->toBe($cause);
});
