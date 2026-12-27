<?php

declare(strict_types=1);

namespace App\Contact\Form;

use App\Contact\Service\SignedTime;
use Symfony\Component\Form\AbstractType;
use Symfony\Component\Form\Extension\Core\Type\EmailType;
use Symfony\Component\Form\Extension\Core\Type\HiddenType;
use Symfony\Component\Form\Extension\Core\Type\TextareaType;
use Symfony\Component\Form\Extension\Core\Type\TextType;
use Symfony\Component\Form\FormBuilderInterface;
use Symfony\Component\Form\FormInterface;
use Symfony\Component\Form\FormView;
use Symfony\Component\OptionsResolver\OptionsResolver;
use Symfony\Component\Validator\Constraints\Blank;
use Symfony\Component\Validator\Constraints\Callback;
use Symfony\Component\Validator\Constraints\Email;
use Symfony\Component\Validator\Constraints\Length;
use Symfony\Component\Validator\Constraints\NotBlank;
use Symfony\Component\Validator\Constraints\Regex;
use Symfony\Component\Validator\Constraints\Sequentially;
use Symfony\Component\Validator\Context\ExecutionContextInterface;

/**
 * The contact form, with its two traps for robots: a field people don't see, and the time it took.
 *
 * @extends AbstractType<ContactMessage>
 */
final class ContactType extends AbstractType
{
    /**
     * The field nobody sees. No identity a browser or a password manager keeps has one of that name.
     */
    public const string TRAP = 'empty';

    public function __construct(
        private readonly SignedTime $signedTime,
    ) {
    }

    #[\Override]
    public function buildForm(FormBuilderInterface $builder, array $options): void
    {
        // One line, as it goes into a header.
        $oneLine = new Regex('/^\P{Cc}*$/Du', message: 'contact.error.unreadable');
        $subjectLength = new Length(max: 150, maxMessage: 'contact.error.subject_length');
        $messageLength = new Length(max: 5000, maxMessage: 'contact.error.message_length', charsetMessage: 'contact.error.unreadable');
        $nameLength = new Length(max: 100, maxMessage: 'contact.error.name_length');

        $builder
            ->add('subject', TextType::class, [
                'label' => 'contact.subject',
                'invalid_message' => 'contact.error.unreadable',
                'attr' => [
                    'maxlength' => $subjectLength->max,
                ],
                'constraints' => new Sequentially([
                    new NotBlank(message: 'contact.error.subject'),
                    $oneLine,
                    $subjectLength,
                ]),
            ])
            ->add('message', TextareaType::class, [
                'label' => 'contact.message',
                'invalid_message' => 'contact.error.unreadable',
                'attr' => [
                    'rows' => 8,
                    'maxlength' => $messageLength->max,
                ],
                'constraints' => new Sequentially([
                    new NotBlank(message: 'contact.error.message'),
                    $messageLength,
                ]),
            ])
            ->add('email', EmailType::class, [
                'label' => 'contact.email',
                'help' => 'contact.email_help',
                'invalid_message' => 'contact.error.unreadable',
                'attr' => [
                    'autocomplete' => 'email',
                ],
                'constraints' => new Sequentially([
                    new NotBlank(message: 'contact.error.email'),
                    // The first refuses what a browser would, the second what a mail header can't hold.
                    new Email(message: 'contact.error.email', mode: Email::VALIDATION_MODE_HTML5),
                    new Email(message: 'contact.error.email', mode: Email::VALIDATION_MODE_STRICT),
                ]),
            ])
            ->add('name', TextType::class, [
                'label' => 'contact.name',
                'required' => false,
                'empty_data' => '',
                'invalid_message' => 'contact.error.unreadable',
                'attr' => [
                    'autocomplete' => 'name',
                    'maxlength' => $nameLength->max,
                ],
                'constraints' => new Sequentially([
                    $oneLine,
                    $nameLength,
                ]),
            ])
            ->add(self::TRAP, TextType::class, [
                'label' => 'contact.trap',
                'mapped' => false,
                'required' => false,
                // On the form, as nobody would see it on the field.
                'error_bubbling' => true,
                'invalid_message' => 'contact.error.trap',
                'constraints' => new Blank(message: 'contact.error.trap'),
                'attr' => [
                    'autocomplete' => 'off',
                    'tabindex' => -1,
                ],
            ])
            ->add('opened', HiddenType::class, [
                'mapped' => false,
                'constraints' => new Callback($this->checkTime(...)),
            ]);
    }

    /**
     * @param FormInterface<ContactMessage> $form
     */
    #[\Override]
    public function finishView(FormView $view, FormInterface $form, array $options): void
    {
        // A page shown again keeps the time it was first opened, as long as it can be used.
        $opened = $view['opened'];
        if ($this->ageOf($opened->vars['value']) === null) {
            $opened->vars['value'] = $this->signedTime->now();
        }

        // A person can't empty it: a program filled it for him.
        $view[self::TRAP]->vars['value'] = '';

        // What the browser puts the visitor on, without a script. An error of the whole form comes
        // before the fields, and the template puts him there.
        $wrong = array_find($form->all(), static fn (FormInterface $field): bool => $field->getErrors()->count() > 0);
        if ($wrong !== null && $form->getErrors()->count() === 0) {
            $field = $view[$wrong->getName()];
            /** @var array<string, mixed> $attributes */
            $attributes = $field->vars['attr'];
            $field->vars['attr'] = [
                ...$attributes,
                'autofocus' => true,
            ];
        }
    }

    #[\Override]
    public function configureOptions(OptionsResolver $resolver): void
    {
        $resolver->setDefaults([
            'csrf_message' => 'contact.error.origin',
            'extra_fields_message' => 'contact.error.unreadable',
        ]);
    }

    private function checkTime(mixed $opened, ExecutionContextInterface $context): void
    {
        $age = $this->ageOf($opened);
        if ($age === null) {
            $context->addViolation('contact.error.expired');
        } elseif ($age < 3) {
            $context->addViolation('contact.error.too_quick');
        }
    }

    /**
     * How long ago the page was opened, in seconds. A signed time serves for a day, so that a robot
     * can't keep one for ever: null then, or when the site didn't sign it.
     */
    private function ageOf(mixed $opened): ?int
    {
        $age = is_string($opened) ? $this->signedTime->age($opened) : null;

        return $age !== null && $age <= 86400 ? $age : null;
    }
}
