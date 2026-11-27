<?php

use App\Http\Controllers\Api\V1\PublicEnquiryApiController;
use App\Http\Controllers\Api\V1\WebhookController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Official Meta & WhatsApp Webhooks
    Route::get('/webhooks/meta', [WebhookController::class, 'verifyMeta']);
    Route::post('/webhooks/meta', [WebhookController::class, 'handleMeta']);

    Route::get('/webhooks/whatsapp', [WebhookController::class, 'verifyWhatsapp']);
    Route::post('/webhooks/whatsapp', [WebhookController::class, 'handleWhatsapp']);

    // Website & Google Ads Landing Page Lead Capture API
    Route::post('/public/enquiries', [PublicEnquiryApiController::class, 'store'])
        ->middleware('throttle:60,1');
});
