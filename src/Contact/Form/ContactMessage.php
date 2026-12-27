<?php

declare(strict_types=1);

namespace App\Contact\Form;

/**
 * What a visitor writes to the owner, filled by the form. It lives as long as the request: nothing
 * stores it.
 */
final class ContactMessage
{
    public string $subject;

    public string $message;

    /**
     * Where the owner answers.
     */
    public string $email;

    public string $name;
}
