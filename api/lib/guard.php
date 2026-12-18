<?php
/**
 * Protections for forms that email an address a visitor typed in (api/v1/lead.php).
 *
 * 1. Cloudflare Turnstile token, checked server-side.
 * 2. One email per address per form per 24 hours.
 * 3. A site-wide cap on accepted submissions per form per rolling hour.
 * 4. Address check before sending: syntax, disposable domains, MX (A/AAAA fallback).
 * 5. Suppression list: addresses that unsubscribed or must not be emailed.
 *
 * Everything is file-based in the data directory, through api_rate_limit() in bootstrap.php.
 *
 * Server settings (read from the environment, all optional):
 *   TURNSTILE_SECRET_KEY  Turnstile secret. When unset, the token check is skipped (one warning
 *                         per process), so this code can deploy before the keys exist.
 *                         api/config.php may define it instead.
 *   LEAD_HOURLY_CAP       Accepted submissions per form per rolling hour (default 30).
 *
 * Suppression list: <data dir>/suppressed-emails.txt, one address (or its lowercase sha256)
 * per line; blank lines and lines starting with # are ignored. Add an address there when
 * someone asks to stop hearing from us. There is no bounce or complaint webhook for mail().
 */

require_once __DIR__ . '/bootstrap.php';

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    http_response_code(404);
    exit;
}

const GUARD_TURNSTILE_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const GUARD_HOURLY_CAP_DEFAULT = 30;
const GUARD_HOUR = 3600;
const GUARD_DAY = 86400;
const GUARD_SUPPRESSION_FILE = 'suppressed-emails.txt';

// ---- 1. Turnstile ------------------------------------------------------------

function guard_turnstile_secret(): string
{
    $secret = api_env('TURNSTILE_SECRET_KEY');
    if ($secret === '') {
        $config = __DIR__ . '/../config.php';
        if (!defined('TURNSTILE_SECRET_KEY') && is_file($config)) {
            require_once $config;
        }
        if (defined('TURNSTILE_SECRET_KEY')) {
            $secret = trim((string) constant('TURNSTILE_SECRET_KEY'));
        }
    }
    // The placeholder from config.example.php counts as unset.
    return strpos($secret, 'YOUR-') === 0 ? '' : $secret;
}

/**
 * POST form fields and return the response body, or null on a network error.
 * Tests replace this with $GLOBALS['__guard_http_post'] so they never reach the network.
 */
function guard_http_post(string $url, array $fields): ?string
{
    $hook = $GLOBALS['__guard_http_post'] ?? null;
    if (is_callable($hook)) {
        return $hook($url, $fields);
    }
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_POSTFIELDS     => http_build_query($fields),
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_TIMEOUT        => 5,
        ]);
        $resp = curl_exec($ch);
        curl_close($ch);
        return is_string($resp) ? $resp : null;
    }
    $ctx = stream_context_create(['http' => [
        'method'  => 'POST',
        'header'  => "Content-Type: application/x-www-form-urlencoded\r\n",
        'content' => http_build_query($fields),
        'timeout' => 5,
    ]]);
    $resp = @file_get_contents($url, false, $ctx);
    return is_string($resp) ? $resp : null;
}

/**
 * True when the request may go on: the token passed, or no secret is configured yet.
 * False for a missing, malformed or rejected token, or when Cloudflare cannot be reached.
 */
function guard_turnstile_ok(string $token): bool
{
    $secret = guard_turnstile_secret();
    if ($secret === '') {
        // PHP keeps nothing between requests here, so "once per process" is kept as once per
        // hour with a marker in the data dir, which stops the warning flooding the error log.
        if (api_rate_limit('turnstile-warning', 'unset', 1, GUARD_HOUR)) {
            error_log('[3d7 guard] TURNSTILE_SECRET_KEY is not set, so the Turnstile check is skipped');
        }
        return true;
    }
    if ($token === '' || strlen($token) > 2048) {
        error_log('[3d7 guard] Turnstile token missing');
        return false;
    }
    $resp = guard_http_post(GUARD_TURNSTILE_URL, ['secret' => $secret, 'response' => $token]);
    if ($resp === null) {
        error_log('[3d7 guard] Turnstile verify unreachable, request dropped');
        return false;
    }
    $data = json_decode($resp, true);
    if (!is_array($data) || ($data['success'] ?? false) !== true) {
        $codes = is_array($data['error-codes'] ?? null) ? implode(',', array_map('strval', $data['error-codes'])) : 'bad-response';
        error_log('[3d7 guard] Turnstile token rejected: ' . substr(preg_replace('/[^a-z0-9,_-]/i', '', $codes), 0, 120));
        return false;
    }
    return true;
}

// ---- 3. Hourly cap per form ---------------------------------------------------

function guard_hourly_cap(): int
{
    $v = api_env('LEAD_HOURLY_CAP');
    if ($v !== '' && ctype_digit($v) && (int) $v >= 1 && (int) $v <= 10000) {
        return (int) $v;
    }
    return GUARD_HOURLY_CAP_DEFAULT;
}

/** Records one accepted submission for $form. False when the form is over its hourly cap. */
function guard_hourly_ok(string $form): bool
{
    $form = preg_replace('/[^a-z0-9-]/', '', strtolower($form));
    $ok = api_rate_limit('hourly-' . $form, 'all', guard_hourly_cap(), GUARD_HOUR);
    if (!$ok) {
        error_log('[3d7 guard] hourly cap reached for form ' . $form . ', submission dropped');
    }
    return $ok;
}

// ---- 4. Address check -------------------------------------------------------------

function guard_email_key(string $email): string
{
    return hash('sha256', strtolower(trim($email)));
}

/** Common throwaway mail domains. Subdomains match too. */
function guard_disposable_domains(): array
{
    return [
        '10minutemail.com', '10minutemail.net', '20minutemail.com', '33mail.com', 'anonaddy.me',
        'burnermail.io', 'byom.de', 'discard.email', 'dispostable.com', 'dropmail.me',
        'emailondeck.com', 'fakeinbox.com', 'getairmail.com', 'getnada.com', 'guerrillamail.biz',
        'guerrillamail.com', 'guerrillamail.de', 'guerrillamail.info', 'guerrillamail.net',
        'guerrillamail.org', 'guerrillamailblock.com', 'grr.la', 'harakirimail.com', 'inboxkitten.com',
        'mail.tm', 'mailcatch.com', 'maildrop.cc', 'mailinator.com', 'mailinator.net', 'mailnesia.com',
        'mailpoof.com', 'mintemail.com', 'moakt.com', 'mohmal.com', 'mytemp.email', 'nada.email',
        'sharklasers.com', 'spam4.me', 'spamgourmet.com', 'temp-mail.io', 'temp-mail.org',
        'tempail.com', 'tempmail.dev', 'tempmail.net', 'tempmailo.com', 'tempr.email', 'throwawaymail.com',
        'tmail.ws', 'tmpmail.net', 'tmpmail.org', 'trashmail.com', 'trashmail.de', 'trashmail.net',
        'yopmail.com', 'yopmail.fr', 'yopmail.net',
    ];
}

/**
 * DNS lookup, as dns_get_record(). Returns false on a DNS error.
 * Tests replace this with $GLOBALS['__guard_dns'] so they never reach the network.
 */
function guard_dns(string $host, int $type)
{
    $hook = $GLOBALS['__guard_dns'] ?? null;
    if (is_callable($hook)) {
        return $hook($host, $type);
    }
    return @dns_get_record($host, $type);
}

/** True when the domain can receive mail: a usable MX, or failing that an A or AAAA record. */
function guard_domain_receives_mail(string $domain): bool
{
    $host = rtrim($domain, '.') . '.';
    $mx = guard_dns($host, DNS_MX);
    if ($mx === false) {
        return false; // DNS error: do not send
    }
    if (is_array($mx) && $mx) {
        foreach ($mx as $r) {
            $target = rtrim((string) ($r['target'] ?? ''), '.');
            if ($target !== '') {
                return true;
            }
        }
        return false; // only a null MX (RFC 7505): the domain accepts no mail
    }
    foreach ([DNS_A, DNS_AAAA] as $type) {
        $r = guard_dns($host, $type);
        if (is_array($r) && $r) {
            return true;
        }
    }
    return false;
}

/** Syntax, disposable list and DNS. Any doubt means "do not send". */
function guard_address_ok(string $email): bool
{
    $email = trim($email);
    if ($email === '' || strlen($email) > 254 || preg_match('/[\r\n\s,;<>]/', $email)) {
        return false;
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return false;
    }
    $domain = strtolower(substr(strrchr($email, '@'), 1));
    if ($domain === '' || strpos($domain, '.') === false) {
        return false;
    }
    foreach (guard_disposable_domains() as $d) {
        if ($domain === $d || substr($domain, -strlen($d) - 1) === '.' . $d) {
            return false;
        }
    }
    return guard_domain_receives_mail($domain);
}

// ---- 5. Suppression -----------------------------------------------------------------

function guard_is_suppressed(string $email): bool
{
    $file = api_data_dir() . GUARD_SUPPRESSION_FILE;
    if (!is_file($file)) {
        return false;
    }
    $lines = @file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        error_log('[3d7 guard] suppression list not readable, visitor email held back');
        return true; // cannot check the list, so do not send
    }
    $addr = strtolower(trim($email));
    $key = guard_email_key($email);
    foreach ($lines as $line) {
        $line = strtolower(trim($line));
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        if ($line === $addr || $line === $key) {
            return true;
        }
    }
    return false;
}

// ---- All checks before emailing a visitor ----------------------------------------------

/**
 * Run checks 2, 4 and 5 before emailing a visitor-typed address. Records the daily marker
 * only when every check passes, so a repeat within 24 hours sends nothing.
 */
function guard_may_email_visitor(string $form, string $email): bool
{
    $form = preg_replace('/[^a-z0-9-]/', '', strtolower($form));
    $tag = $form . ' ' . substr(guard_email_key($email), 0, 12);
    if (guard_is_suppressed($email)) {
        error_log('[3d7 guard] visitor email skipped (suppressed): ' . $tag);
        return false;
    }
    if (!guard_address_ok($email)) {
        error_log('[3d7 guard] visitor email skipped (address check failed): ' . $tag);
        return false;
    }
    if (!api_rate_limit('daily-' . $form, guard_email_key($email), 1, GUARD_DAY)) {
        error_log('[3d7 guard] visitor email skipped (already emailed in the last 24 hours): ' . $tag);
        return false;
    }
    return true;
}
