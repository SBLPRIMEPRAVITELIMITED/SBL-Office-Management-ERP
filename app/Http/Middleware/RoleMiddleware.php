<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class RoleMiddleware
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        if (! $user || ! $user->is_active) {
            abort(403, 'Inactive or unauthenticated user.');
        }

        if ($user->isCeo() || $user->hasAnyRole($roles)) {
            return $next($request);
        }

        abort(403, 'You are not authorized to access this department module.');
    }
}
