<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

/**
 * Encryption, API key generation/hashing, and webhook HMAC verification helpers.
 * Uses AES-256-GCM via OpenSSL; never exposes raw secrets or tokens.
 */
final class Crypto
{
    private const CIPHER = 'aes-256-gcm';

    private static function deriveKey(): string
    {
        $raw = defined('WA_ENCRYPTION_KEY') && WA_ENCRYPTION_KEY !== ''
            ? WA_ENCRYPTION_KEY
            : (getenv('APP_ENCRYPTION_KEY') ?: (defined('DB_NAME') ? 'sbl-wa-key-' . DB_NAME . '-' . __FILE__ : 'sbl-wa-local-dev-key'));
        return hash('sha256', (string)$raw, true);
    }

    public static function encrypt(string $plaintext): string
    {
        if ($plaintext === '') {
            return '';
        }
        $key = self::deriveKey();
        $iv = random_bytes(12);
        $tag = '';
        $ciphertext = openssl_encrypt($plaintext, self::CIPHER, $key, OPENSSL_RAW_DATA, $iv, $tag);
        if ($ciphertext === false) {
            throw new \RuntimeException('Failed to encrypt credential.');
        }
        return 'v1:' . base64_encode($iv . $tag . $ciphertext);
    }

    public static function decrypt(string $encoded): string
    {
        if ($encoded === '') {
            return '';
        }
        if (!str_starts_with($encoded, 'v1:')) {
            return '';
        }
        $blob = base64_decode(substr($encoded, 3), true);
        if ($blob === false || strlen($blob) < 28) {
            return '';
        }
        $iv = substr($blob, 0, 12);
        $tag = substr($blob, 12, 16);
        $ciphertext = substr($blob, 28);
        $plain = openssl_decrypt($ciphertext, self::CIPHER, self::deriveKey(), OPENSSL_RAW_DATA, $iv, $tag);
        return $plain === false ? '' : $plain;
    }

    public static function maskToken(string $token): string
    {
        $len = strlen($token);
        if ($len === 0) {
            return '';
        }
        if ($len <= 10) {
            return str_repeat('•', $len);
        }
        return substr($token, 0, 6) . '••••' . substr($token, -4);
    }

    /**
     * Generates a client REST API key. Plaintext is returned once and never stored.
     * @return array{plain:string, prefix:string, hash:string}
     */
    public static function generateApiKey(): array
    {
        $random = bin2hex(random_bytes(24));
        $plain = 'sbl_wa_' . $random;
        return [
            'plain'  => $plain,
            'prefix' => substr($plain, 0, 15) . '…',
            'hash'   => self::hashApiKey($plain),
        ];
    }

    public static function hashApiKey(string $plain): string
    {
        return hash('sha256', trim($plain));
    }

    public static function verifyWebhookSignature(string $rawBody, string $signatureHeader, string $appSecret): bool
    {
        if ($appSecret === '' || $signatureHeader === '') {
            return false;
        }
        $expected = 'sha256=' . hash_hmac('sha256', $rawBody, $appSecret);
        return hash_equals($expected, trim($signatureHeader));
    }

    public static function generateVerifyToken(): string
    {
        return 'sbl_wh_' . bin2hex(random_bytes(16));
    }
}
