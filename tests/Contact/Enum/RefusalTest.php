<?php

declare(strict_types=1);

use App\Contact\Enum\Refusal;
use Symfony\Contracts\Translation\TranslatorInterface;

covers(Refusal::class);

it('tells the visitor, in his language, that his text is still there', function (Refusal $refusal): void {
    $translator = service('translator', TranslatorInterface::class);

    expect($translator->trans($refusal->value, locale: 'fr'))->toContain('est toujours là')
        ->and($translator->trans($refusal->value, locale: 'en'))->toContain('is still here');
})->with(Refusal::cases());
