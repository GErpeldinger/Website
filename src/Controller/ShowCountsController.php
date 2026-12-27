<?php

declare(strict_types=1);

namespace App\Controller;

use App\Board\LiveBoard;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\Routing\Attribute\Route;

/**
 * The totals, for a page that missed some: the hub keeps no history.
 */
final readonly class ShowCountsController
{
    public function __construct(
        private LiveBoard $board,
    ) {
    }

    #[Route('/counts', name: 'counts', methods: 'GET')]
    public function __invoke(): JsonResponse
    {
        return new JsonResponse($this->board->totals());
    }
}
