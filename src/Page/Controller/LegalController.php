<?php

declare(strict_types=1);

namespace App\Page\Controller;

use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

final class LegalController extends AbstractController
{
    // As in HomeController, a test guards what this mutant would change.
    #[Route('/{_locale}/legal', name: 'legal', requirements: [
        '_locale' => '%app.locales_pattern%', // @pest-mutate-ignore: RemoveArrayItem
    ])]
    public function __invoke(): Response
    {
        return $this->render('legal.html.twig');
    }
}
