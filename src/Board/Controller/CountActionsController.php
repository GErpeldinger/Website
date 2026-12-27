<?php

declare(strict_types=1);

namespace App\Board\Controller;

use App\Board\Enum\Action;
use App\Board\Service\LiveBoard;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\RateLimit;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\Routing\Attribute\Route;

/**
 * What a visitor did in the last seconds, from the page. Anyone can send it, so it is bounded: the
 * site's own page only, a few of each action, and so many requests a minute from one address.
 */
final readonly class CountActionsController
{
    public function __construct(
        private LiveBoard $board,
    ) {
    }

    #[Route('/counts', name: 'count_actions', methods: 'POST')]
    #[RateLimit('counts')]
    public function __invoke(Request $request): JsonResponse
    {
        // A browser names the page's origin in every POST that a script sends.
        if ($request->headers->get('Origin') !== $request->getSchemeAndHttpHost()) {
            throw new AccessDeniedHttpException('Only the site itself reports actions.');
        }

        $report = $request->getPayload();
        $counts = [];
        foreach (Action::cases() as $action) {
            // 20 of each is more than a visitor can do in the page's few seconds.
            $counts[$action->value] = clamp($report->getInt($action->value), 0, 20);
        }

        if (array_sum($counts) === 0) {
            throw new BadRequestHttpException('No action to count.');
        }

        return new JsonResponse($this->board->count($counts));
    }
}
