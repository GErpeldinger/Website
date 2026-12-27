<?php

declare(strict_types=1);

namespace App\Contact\Controller;

use App\Contact\Enum\Refusal;
use App\Contact\Form\ContactMessage;
use App\Contact\Form\ContactType;
use App\Contact\Service\Postman;
use App\Contact\Service\SendingLimits;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\Form\FormError;
use Symfony\Component\Form\FormInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Contracts\Translation\TranslatorInterface;

/**
 * Writing to the owner. Whatever goes wrong, the visitor gets his text back.
 */
final class ContactController extends AbstractController
{
    public function __construct(
        private readonly Postman $postman,
        private readonly SendingLimits $limits,
        private readonly TranslatorInterface $translator,
    ) {
    }

    // As in HomeController, a test guards what these mutants would change.
    #[Route('/{_locale}/contact', name: 'contact', requirements: [
        '_locale' => '%app.locales_pattern%', // @pest-mutate-ignore: RemoveArrayItem
    ], methods: ['GET', 'POST'])] // @pest-mutate-ignore: RemoveArrayItem
    public function __invoke(Request $request): Response
    {
        if (! $this->postman->isReady()) {
            return $this->page(null, Response::HTTP_SERVICE_UNAVAILABLE);
        }

        $message = new ContactMessage();
        $form = $this->createForm(ContactType::class, $message)->handleRequest($request);
        if (! $form->isSubmitted()) {
            return $this->page($form, Response::HTTP_OK);
        }

        if (! $form->isValid()) {
            return $this->page($form, Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        // Never null: the server always has an address for a request.
        $address = (string) $request->getClientIp(); // @pest-mutate-ignore: RemoveStringCast
        $refusal = $this->limits->refuse($address)
            ?? ($this->postman->deliver($message) ? null : Refusal::NotSent);
        if (! $refusal instanceof Refusal) {
            $this->limits->countSent();

            return $this->redirectToRoute('contact_sent', status: Response::HTTP_SEE_OTHER);
        }

        $form->addError(new FormError($this->translator->trans($refusal->value)));

        return $this->page($form, $refusal === Refusal::NotSent ? Response::HTTP_BAD_GATEWAY : Response::HTTP_TOO_MANY_REQUESTS);
    }

    /**
     * @param FormInterface<ContactMessage>|null $form none when the site can't send
     */
    private function page(?FormInterface $form, int $status): Response
    {
        return $this->render('contact/form.html.twig', [
            'form' => $form,
        ], new Response(status: $status));
    }
}
