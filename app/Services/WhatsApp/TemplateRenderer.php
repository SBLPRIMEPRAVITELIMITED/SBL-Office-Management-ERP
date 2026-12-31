<?php
declare(strict_types=1);

namespace App\Services\WhatsApp;

/**
 * Extracts dynamic placeholders (e.g. {{1}}, {{customer_name}}), renders safe previews,
 * and builds Meta Cloud API template components.
 */
final class TemplateRenderer
{
    /** @return string[] */
    public static function extractVariables(string $bodyText): array
    {
        if (!preg_match_all('/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/', $bodyText, $matches)) {
            return [];
        }
        return array_values(array_unique($matches[1]));
    }

    /**
     * Renders template body using either associative ({"customer_name":"Ravi"})
     * or positional (["Ravi", "₹5000"]) variables.
     */
    public static function render(string $bodyText, array $variables): string
    {
        $isList = array_is_list($variables);
        return (string)preg_replace_callback(
            '/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/',
            static function (array $m) use ($variables, $isList): string {
                $token = $m[1];
                if (array_key_exists($token, $variables)) {
                    return (string)$variables[$token];
                }
                if ($isList && ctype_digit($token)) {
                    $idx = ((int)$token) - 1;
                    if (array_key_exists($idx, $variables)) {
                        return (string)$variables[$idx];
                    }
                }
                return $m[0];
            },
            $bodyText
        );
    }

    /**
     * Builds Meta Cloud API template body parameters in template placeholder order.
     */
    public static function buildMetaComponents(string $bodyText, array $variables): array
    {
        $orderedKeys = self::extractVariables($bodyText);
        if (empty($orderedKeys) && empty($variables)) {
            return [];
        }
        $isList = array_is_list($variables);
        $params = [];
        if (!empty($orderedKeys)) {
            foreach ($orderedKeys as $i => $key) {
                $val = '';
                if (array_key_exists($key, $variables)) {
                    $val = (string)$variables[$key];
                } elseif ($isList && array_key_exists($i, $variables)) {
                    $val = (string)$variables[$i];
                }
                $params[] = ['type' => 'text', 'text' => $val];
            }
        } else {
            foreach ($variables as $val) {
                $params[] = ['type' => 'text', 'text' => (string)$val];
            }
        }

        return [
            [
                'type'       => 'body',
                'parameters' => $params,
            ],
        ];
    }
}
