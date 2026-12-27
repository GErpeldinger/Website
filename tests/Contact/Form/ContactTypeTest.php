<?php

declare(strict_types=1);

use App\Contact\Form\ContactMessage;
use App\Contact\Form\ContactType;
use App\Contact\Service\SignedTime;
use Symfony\Component\Clock\Clock;
use Symfony\Component\Clock\MockClock;
use Symfony\Component\Clock\NativeClock;
use Symfony\Component\Form\FormFactoryInterface;
use Symfony\Component\Form\FormInterface;
use Symfony\Component\Form\FormView;

covers(ContactType::class);

beforeEach(fn () => Clock::set(new MockClock('2026-12-27 12:00:00')));
afterEach(fn () => Clock::set(new NativeClock()));

/**
 * @return FormInterface<ContactMessage> without the check of the page it comes from, which needs a request
 */
function contactForm(): FormInterface
{
    return service('form.factory', FormFactoryInterface::class)->create(ContactType::class, new ContactMessage(), [
        'csrf_protection' => false,
    ]);
}

/**
 * @param array<string, mixed> $typed
 *
 * @return FormInterface<ContactMessage> sent some seconds after the page was opened
 */
function submitted(array $typed = [], int $after = 3): FormInterface
{
    $opened = service(SignedTime::class, SignedTime::class)->now();
    Clock::get()->sleep($after);

    return contactForm()->submit([
        'subject' => 'Une question',
        'message' => 'Bonjour.',
        'email' => 'visitor@example.org',
        'name' => 'Ada',
        'empty' => '',
        'opened' => $opened,
        ...$typed,
    ]);
}

/**
 * @param FormInterface<ContactMessage> $form
 *
 * @return array<string, list<string>> the messages, by field; those of the form itself are under ''
 */
function mistakes(FormInterface $form): array
{
    $mistakes = [];
    foreach ($form->getErrors(true) as $error) {
        $field = $error->getOrigin();
        $mistakes[! $field instanceof FormInterface || $field->isRoot() ? '' : $field->getName()][] = $error->getMessage();
    }

    return $mistakes;
}

/**
 * @return array<string, mixed>
 */
function attributesOf(FormView $view, string $field): array
{
    /** @var array<string, mixed> $attributes */
    $attributes = $view[$field]->vars['attr'];

    return $attributes;
}

it('reads what the visitor wrote', function (): void {
    $form = submitted([
        'message' => " Une ligne.\r\nUne autre. ",
    ]);

    expect(mistakes($form))->toBe([])
        ->and($form->getData()->subject)->toBe('Une question')
        ->and($form->getData()->message)->toBe("Une ligne.\nUne autre.")
        ->and($form->getData()->email)->toBe('visitor@example.org')
        ->and($form->getData()->name)->toBe('Ada');
});

it('does without a name', function (): void {
    $form = submitted([
        'name' => '',
    ]);

    expect(mistakes($form))->toBe([])
        ->and($form->getData()->name)->toBe('');
});

it('says what is wrong with a field, once, on that field', function (string $field, mixed $typed, string $message): void {
    expect(mistakes(submitted([
        $field => $typed,
    ])))->toBe([
        $field => [$message],
    ]);
})->with([
    'no subject' => ['subject', '', 'Donnez un sujet à votre message.'],
    'a blank subject' => ['subject', " \r\n ", 'Donnez un sujet à votre message.'],
    'a long subject' => ['subject', str_repeat('é', 151), "Ce sujet est trop long\u{A0}: 150 caractères au plus."],
    'a subject with a header' => ['subject', "Hi\r\nBcc: b@example.org", 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'a subject in another charset' => ['subject', "\xE9", 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'a list of subjects' => ['subject', ['a'], 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'no message' => ['message', '', 'Écrivez votre message.'],
    'a blank message' => ['message', " \r\n ", 'Écrivez votre message.'],
    'a long message' => ['message', str_repeat('é', 5001), "Votre message est trop long\u{A0}: 5000 caractères au plus."],
    'a message in another charset' => ['message', "\xE9t\xE9", 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'a list of messages' => ['message', ['a'], 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'no address' => ['email', '', 'Donnez une adresse e-mail complète, comme nom@example.com.'],
    'half an address' => ['email', 'visitor@', 'Donnez une adresse e-mail complète, comme nom@example.com.'],
    'an address without a domain' => ['email', 'visitor@example', 'Donnez une adresse e-mail complète, comme nom@example.com.'],
    'two addresses' => ['email', 'a@example.org,b@example.org', 'Donnez une adresse e-mail complète, comme nom@example.com.'],
    'an address with a header' => ['email', "a@example.org\r\nBcc: b@example.org", 'Donnez une adresse e-mail complète, comme nom@example.com.'],
    // A browser takes this one, a mail header doesn't.
    'an address with two dots' => ['email', 'a..b@example.org', 'Donnez une adresse e-mail complète, comme nom@example.com.'],
    // A mail header takes this one, OVH's server and a browser don't.
    'an accent before the @' => ['email', 'é@example.org', 'Donnez une adresse e-mail complète, comme nom@example.com.'],
    'a list of addresses' => ['email', ['a'], 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'a long name' => ['name', str_repeat('é', 101), "Ce nom est trop long\u{A0}: 100 caractères au plus."],
    'a name with a header' => ['name', "Eve\nBcc: b@example.org", 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'a name in another charset' => ['name', "\xE9", 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
    'a list of names' => ['name', ['a'], 'Le site n’a pas pu lire ce qu’il a reçu ici.'],
]);

it('counts a new line as one character, as the browser does', function (): void {
    expect(mistakes(submitted([
        'message' => str_repeat('a', 2500) . str_repeat("\r\n", 2499) . 'a',
        'name' => str_repeat('é', 100),
        'subject' => str_repeat('é', 150),
    ])))->toBe([]);
});

it('takes who fills the hidden field for a robot, says so, and empties it', function (mixed $typed): void {
    $form = submitted([
        'empty' => $typed,
    ]);

    expect($form->getErrors()[0]->getMessage())->toContain('un champ caché était rempli')
        ->and($form->getErrors())->toHaveCount(1)
        ->and($form->createView()['empty']->vars['value'])->toBe('');
})->with(['https://example.com', [['a']]]);

it('refuses a field it does not have', function (): void {
    expect(mistakes(submitted([
        'phone' => 'Hi',
    ])))->toBe([
        '' => ['Le site n’a pas pu lire ce qu’il a reçu ici.'],
    ]);
});

it('takes the message from three seconds to a day after the page was opened', function (int $after, ?string $said): void {
    $mistakes = mistakes(submitted(after: $after));

    expect($said === null ? $mistakes : $mistakes['opened'][0])->toBe($said ?? []);
})->with([
    'two seconds' => [2, "C’est allé si vite que le site vous a pris pour un robot. Votre message est toujours là\u{A0}: attendez quelques secondes et envoyez-le de nouveau."],
    'three seconds' => [3, null],
    'a day' => [86400, null],
    'more' => [86401, "Cette page est ouverte depuis trop longtemps. Votre message est toujours là\u{A0}: envoyez-le de nouveau."],
]);

it('refuses a time that is not the site’s, or none', function (?string $opened): void {
    expect(mistakes(submitted([
        'opened' => $opened,
    ])))->toBe([
        'opened' => ["Cette page est ouverte depuis trop longtemps. Votre message est toujours là\u{A0}: envoyez-le de nouveau."],
    ]);
})->with(['1766836800-forged', null]);

it('keeps the time the page was first opened, for as long as it serves', function (int $after, int $age): void {
    $shown = submitted([
        'message' => '',
    ], $after)->createView()['opened']->vars['value'];
    assert(is_string($shown));

    expect(service(SignedTime::class, SignedTime::class)->age($shown))->toBe($age);
})->with([
    'too quick' => [1, 1],
    'a day' => [86400, 86400],
    'more' => [86401, 0],
]);

it('signs the time of a new page', function (): void {
    $opened = contactForm()->createView()['opened']->vars['value'];
    assert(is_string($opened));

    expect(service(SignedTime::class, SignedTime::class)->age($opened))->toBe(0);
});

it('puts the visitor on the first mistake', function (): void {
    $view = submitted([
        'email' => '',
        'name' => "\n",
        'message' => 'Hi',
    ])->createView();

    expect(attributesOf($view, 'email'))->toBe([
        'autocomplete' => 'email',
        'autofocus' => true,
    ])
        ->and(attributesOf($view, 'name'))->not->toHaveKey('autofocus')
        ->and(attributesOf($view, 'message'))->not->toHaveKey('autofocus');
});

it('leaves him to the error of the whole form when there is one', function (): void {
    $view = submitted([
        'email' => '',
    ], 0)->createView();

    expect(attributesOf($view, 'email'))->not->toHaveKey('autofocus');
});

it('puts him nowhere on a page without a mistake', function (): void {
    $view = submitted()->createView();

    foreach (['subject', 'message', 'email', 'name', 'empty', 'opened'] as $field) {
        expect(attributesOf($view, $field))->not->toHaveKey('autofocus');
    }
});

it('names its fields', function (): void {
    $view = contactForm()->createView();

    expect($view['subject']->vars['label'])->toBe('contact.subject')
        ->and($view['message']->vars['label'])->toBe('contact.message')
        ->and($view['email']->vars['label'])->toBe('contact.email')
        ->and($view['name']->vars['label'])->toBe('contact.name')
        ->and($view['empty']->vars['label'])->toBe('contact.trap');
});

it('helps the browser fill it, and hides the trap from it', function (): void {
    $view = contactForm()->createView();

    expect(attributesOf($view, 'subject'))->toBe([
        'maxlength' => 150,
    ])
        ->and(attributesOf($view, 'message'))->toBe([
            'rows' => 8,
            'maxlength' => 5000,
        ])
        ->and(attributesOf($view, 'email'))->toBe([
            'autocomplete' => 'email',
        ])
        ->and(attributesOf($view, 'name'))->toBe([
            'autocomplete' => 'name',
            'maxlength' => 100,
        ])
        ->and(attributesOf($view, 'empty'))->toBe([
            'autocomplete' => 'off',
            'tabindex' => -1,
        ])
        ->and($view['subject']->vars['required'])->toBeTrue()
        ->and($view['message']->vars['required'])->toBeTrue()
        ->and($view['email']->vars['required'])->toBeTrue()
        ->and($view['name']->vars['required'])->toBeFalse()
        ->and($view['empty']->vars['required'])->toBeFalse();
});
