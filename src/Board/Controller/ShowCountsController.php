<?php

declare(strict_types=1);

namespace App\Board\Controller;

use App\Board\Service\Audience;
use App\Board\Service\LiveBoard;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

/**
 * The totals and the visitors online, for a page that missed some: the hub keeps no history.
 */
final readonly class ShowCountsController
{
    public function __construct(
        private LiveBoard $board,
        private Audience $audience,
    ) {
    }

    #[Route('/counts', name: 'counts', methods: 'GET')]
    public function __invoke(): JsonResponse
    {
        return new JsonResponse([
            ...$this->board->totals(),
            'online' => $this->audience->online(),
        ]);
    }
}
