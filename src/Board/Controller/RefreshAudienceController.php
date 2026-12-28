<?php

declare(strict_types=1);

namespace App\Board\Controller;

use App\Board\Service\Audience;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

/**
 * The tick of the server's clock (the Caddyfile), which answers anyone else with a 404.
 */
final readonly class RefreshAudienceController
{
    public function __construct(
        private Audience $audience,
    ) {
    }

    #[Route('/online', name: 'refresh_audience', methods: 'GET')]
    public function __invoke(): Response
    {
        $this->audience->refresh();

        return new Response(status: Response::HTTP_NO_CONTENT);
    }
}
