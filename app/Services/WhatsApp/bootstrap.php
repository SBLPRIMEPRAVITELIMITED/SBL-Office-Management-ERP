<?php
declare(strict_types=1);

/**
 * Deterministic loader for WhatsApp Business API Management services.
 * Ensures interfaces are loaded before concrete providers.
 */
require_once __DIR__ . '/WhatsAppDatabase.php';
require_once __DIR__ . '/Crypto.php';
require_once __DIR__ . '/PhoneHelper.php';
require_once __DIR__ . '/TemplateRenderer.php';
require_once __DIR__ . '/WhatsAppProviderInterface.php';
require_once __DIR__ . '/MockWhatsAppProvider.php';
require_once __DIR__ . '/MetaCloudProvider.php';
require_once __DIR__ . '/WhatsAppService.php';
