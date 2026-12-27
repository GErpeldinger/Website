<?php

declare(strict_types=1);

use App\Contact\Form\ContactMessage;

covers(ContactMessage::class);

it('holds nothing until the form fills it', function (): void {
    expect(get_object_vars(new ContactMessage()))->toBe([]);
});
