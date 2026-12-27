<?php

declare(strict_types=1);

namespace App\Contact\Controller;

use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Where a message that left leads: reloading this page sends nothing again.
 */
final class SentController extends AbstractController
{
    // As in HomeController, a test guards what this mutant would change.
    #[Route('/{_locale}/contact/sent', name: 'contact_sent', requirements: [
        '_locale' => '%app.locales_pattern%', // @pest-mutate-ignore: RemoveArrayItem
    ])]
    public function __invoke(): Response
    {
        return $this->render('contact/sent.html.twig');
    }
}
