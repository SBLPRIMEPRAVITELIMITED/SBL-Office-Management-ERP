<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

/**
 * E.164 phone normalization (defaults 10-digit Indian numbers to +91).
 */
final class PhoneHelper
{
    public static function normalize(string $phone): string
    {
        $trimmed = trim($phone);
        if ($trimmed === '') {
            return '';
        }
        $digits = preg_replace('/[^0-9]/', '', $trimmed) ?? '';
        if ($digits === '') {
            return '';
        }
        if (str_starts_with($trimmed, '+')) {
            return '+' . $digits;
        }
        if (strlen($digits) === 10) {
            return '+91' . $digits;
        }
        if (strlen($digits) === 11 && str_starts_with($digits, '0')) {
            return '+91' . substr($digits, 1);
        }
        return '+' . $digits;
    }

    public static function digitsOnly(string $phone): string
    {
        return preg_replace('/[^0-9]/', '', self::normalize($phone)) ?? '';
    }

    public static function isValidE164(string $phone): bool
    {
        return (bool)preg_match('/^\+[1-9]\d{7,14}$/', self::normalize($phone));
    }
}
