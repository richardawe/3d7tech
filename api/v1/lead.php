<?php
/**
 * Lead capture for 3d7tech.com: contact form, readiness check and AI plan tool.
 *
 * POST /api/v1/lead.php  (JSON)
 * {type: "contact"|"readiness"|"ai-plan", name, email, company, role, teamSize, message, topic,
 *  consent, payload: {}, utm: {}, website (honeypot), startedAt (ms timestamp)}
 *
 * Server settings (all optional, read from the environment):
 *   LEADS_DIR          directory for leads.jsonl, ideally outside the web root (default: api/data)
 *   LEAD_NOTIFY_EMAIL  where new-lead emails go (default: richard.awe@3d7tech.com)
 *   MAIL_FROM          sender address (default: noreply@3d7tech.com)
 *   HUBSPOT_TOKEN      HubSpot private-app token; when empty, HubSpot is skipped
 *   TURNSTILE_SECRET_KEY, LEAD_HOURLY_CAP  see api/lib/guard.php
 *
 * Abuse protection (api/lib/guard.php): a Turnstile token (turnstileToken in the JSON), a cap on
 * accepted submissions per form per hour, and before any email to the visitor: suppression list,
 * address check and one email per address per form per 24 hours. A request stopped by any of
 * these gets the same {"ok":true} answer as a real one, so nothing is revealed about an address.
 */

error_reporting(0);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

require_once __DIR__ . '/../lib/bootstrap.php';
require_once __DIR__ . '/../lib/guard.php';
header('X-Content-Type-Options: nosniff');

const LEAD_MAX_BODY = 32768; // 32 KB
const LEAD_MIN_SECONDS = 3;
const LEAD_RATE_MAX = 5;
const LEAD_RATE_WINDOW = 600; // 10 minutes
const CALENDLY_URL = 'https://calendly.com/consult3d7tech/project-consultancy';

$originOk = api_cors('POST, OPTIONS', 'Content-Type');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST, OPTIONS');
    api_json(405, ['ok' => false, 'error' => 'Method not allowed.']);
}
if (!$originOk) {
    api_json(403, ['ok' => false, 'error' => 'Request not allowed.']);
}

// Body size limit
$len = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
if ($len > LEAD_MAX_BODY) {
    api_json(413, ['ok' => false, 'error' => 'Request too large.']);
}
$raw = file_get_contents('php://input', false, null, 0, LEAD_MAX_BODY + 1);
if ($raw === false || strlen($raw) > LEAD_MAX_BODY) {
    api_json(413, ['ok' => false, 'error' => 'Request too large.']);
}
$in = json_decode($raw, true, 16);
if (!is_array($in)) {
    api_json(400, ['ok' => false, 'error' => 'Invalid request.']);
}

// Honeypot: pretend success, drop the lead.
if (trim((string) ($in['website'] ?? '')) !== '') {
    api_json(200, ['ok' => true]);
}

// Timing: forms submitted faster than a person could fill them are dropped the same way.
// A negative gap means the visitor's clock is ahead of ours, so it is allowed through.
$startedAt = $in['startedAt'] ?? null;
if (!is_numeric($startedAt)) {
    api_json(200, ['ok' => true]);
}
$elapsedMs = (int) round(microtime(true) * 1000) - (int) $startedAt;
if ($elapsedMs >= 0 && $elapsedMs < LEAD_MIN_SECONDS * 1000) {
    api_json(200, ['ok' => true]);
}

// Rate limit: 5 submissions per IP per 10 minutes.
$ipHash = api_ip_hash();
if (!api_rate_limit('lead', $ipHash, LEAD_RATE_MAX, LEAD_RATE_WINDOW)) {
    header('Retry-After: ' . LEAD_RATE_WINDOW);
    api_json(429, ['ok' => false, 'error' => 'Too many submissions. Please try again in a few minutes.']);
}

/** Trim, strip control characters and cap the length of a string field. */
function lead_str($v, int $max): string
{
    if (!is_scalar($v)) {
        return '';
    }
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', (string) $v);
    $s = trim((string) $s);
    return mb_substr($s, 0, $max, 'UTF-8');
}

/** Single-line version for names and headers: no line breaks at all. */
function lead_line($v, int $max): string
{
    return trim(preg_replace('/[\r\n\t]+/', ' ', lead_str($v, $max)));
}

$types = ['contact', 'readiness', 'ai-plan'];
$teamSizes = ['', '1-10', '11-50', '51-250', '250+'];

$lead = [
    'type'     => lead_line($in['type'] ?? '', 20),
    'name'     => lead_line($in['name'] ?? '', 120),
    'email'    => lead_line($in['email'] ?? '', 200),
    'company'  => lead_line($in['company'] ?? '', 160),
    'role'     => lead_line($in['role'] ?? '', 120),
    'teamSize' => lead_line($in['teamSize'] ?? '', 20),
    'topic'    => lead_line($in['topic'] ?? '', 120),
    'message'  => lead_str($in['message'] ?? '', 4000),
    'consent'  => ($in['consent'] ?? false) === true,
];

if (!in_array($lead['type'], $types, true)) {
    api_json(400, ['ok' => false, 'error' => 'Invalid request.']);
}
if ($lead['name'] === '') {
    api_json(400, ['ok' => false, 'error' => 'Please enter your name.']);
}
if (!filter_var($lead['email'], FILTER_VALIDATE_EMAIL)) {
    api_json(400, ['ok' => false, 'error' => 'Please enter a valid email address.']);
}
if (!$lead['consent']) {
    api_json(400, ['ok' => false, 'error' => 'Please tick the consent box.']);
}
if (!in_array($lead['teamSize'], $teamSizes, true)) {
    $lead['teamSize'] = '';
}

// Turnstile: a missing or failed token stores nothing and sends nothing.
if (!guard_turnstile_ok(is_string($in['turnstileToken'] ?? null) ? trim($in['turnstileToken']) : '')) {
    api_json(200, ['ok' => true]);
}

// Site-wide cap per form per rolling hour, which holds against rotating IP addresses.
if (!guard_hourly_ok($lead['type'])) {
    api_json(200, ['ok' => true]);
}

// Payload: any JSON object, re-encoded and capped.
$payload = is_array($in['payload'] ?? null) ? $in['payload'] : [];
if (strlen(json_encode($payload)) > 24000) {
    $payload = ['truncated' => true];
}

// UTM: only the five known keys.
$utm = [];
if (is_array($in['utm'] ?? null)) {
    foreach (['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as $k) {
        if (isset($in['utm'][$k])) {
            $v = lead_line($in['utm'][$k], 200);
            if ($v !== '') {
                $utm[$k] = $v;
            }
        }
    }
}

// Save first. The lead must be kept even if email or HubSpot fail.
$record = array_merge(
    ['ts' => gmdate('c'), 'ipHash' => $ipHash, 'ua' => lead_line($_SERVER['HTTP_USER_AGENT'] ?? '', 300)],
    $lead,
    ['payload' => $payload, 'utm' => $utm]
);
$line = json_encode($record, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
if (!api_append_line(api_data_dir() . 'leads.jsonl', $line)) {
    error_log('[3d7 lead] could not write leads.jsonl');
    api_json(500, ['ok' => false, 'error' => 'We could not save your details. Please email us instead.']);
}

// ---- Email ---------------------------------------------------------------

function e(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** Summarise readiness scores from the payload, as plain text lines. */
function readiness_lines(array $payload): array
{
    $s = $payload['scores'] ?? null;
    if (!is_array($s)) {
        return [];
    }
    $out = [];
    $out[] = 'Overall: ' . lead_line($s['overall'] ?? '', 40) . ' (' . (int) ($s['total'] ?? 0) . ' out of 30)';
    $names = ['strategy' => 'Strategy', 'data' => 'Data', 'people' => 'People and change', 'process' => 'Process', 'governance' => 'Governance'];
    foreach ($names as $id => $label) {
        $d = $s['dimensions'][$id] ?? null;
        if (is_array($d)) {
            $out[] = $label . ': ' . lead_line($d['band'] ?? '', 20) . ' (' . (int) ($d['score'] ?? 0) . ' out of 6)';
        }
    }
    return $out;
}

function send_mail(string $to, string $subject, string $body, string $from, string $replyTo = ''): bool
{
    $headers = [
        'From: 3D7 Technologies <' . $from . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: 8bit',
        'X-Mailer: 3d7tech-lead',
    ];
    if ($replyTo !== '') {
        $headers[] = 'Reply-To: ' . $replyTo;
    }
    $encodedSubject = mb_encode_mimeheader($subject, 'UTF-8', 'B', "\r\n");
    $ok = @mail($to, $encodedSubject, $body, implode("\r\n", $headers), '-f' . $from);
    if (!$ok) {
        error_log('[3d7 lead] mail() failed for ' . $to);
    }
    return (bool) $ok;
}

$notifyTo = api_env('LEAD_NOTIFY_EMAIL') ?: 'richard.awe@3d7tech.com';
$mailFrom = api_env('MAIL_FROM') ?: 'noreply@3d7tech.com';
if (!filter_var($mailFrom, FILTER_VALIDATE_EMAIL)) {
    $mailFrom = 'noreply@3d7tech.com';
}

$subject = 'New 3d7tech.com lead: ' . $lead['type'] . ' from ' . e($lead['name'])
    . ($lead['company'] !== '' ? ' (' . e($lead['company']) . ')' : '');

$body = [];
$body[] = 'New lead from 3d7tech.com';
$body[] = '';
foreach ([
    'Type' => $lead['type'],
    'Name' => $lead['name'],
    'Email' => $lead['email'],
    'Company' => $lead['company'],
    'Role' => $lead['role'],
    'Team size' => $lead['teamSize'],
    'Topic' => $lead['topic'],
    'Consent' => $lead['consent'] ? 'yes' : 'no',
    'Received' => $record['ts'],
] as $label => $value) {
    $body[] = $label . ': ' . e((string) $value);
}
if ($lead['message'] !== '') {
    $body[] = '';
    $body[] = 'Message:';
    $body[] = e($lead['message']);
}
if ($lead['type'] === 'readiness') {
    $body[] = '';
    $body[] = 'Readiness scores:';
    foreach (readiness_lines($payload) as $l) {
        $body[] = '  ' . e($l);
    }
}
if ($lead['type'] === 'ai-plan') {
    $body[] = '';
    $body[] = 'AI plan:';
    $body[] = '  Business: ' . e(lead_line($payload['businessName'] ?? '', 200));
    $body[] = '  Website: ' . e(lead_line($payload['url'] ?? '', 300));
    $plan = $payload['plan'] ?? null;
    if (is_array($plan)) {
        $body[] = '  Recommended workflow: ' . e(lead_str($plan['recommended_workflow_summary'] ?? '', 2000));
        $body[] = '  First steps: ' . e(lead_str($plan['implementation_notes'] ?? '', 2000));
    }
}
if ($utm) {
    $body[] = '';
    $body[] = 'UTM:';
    foreach ($utm as $k => $v) {
        $body[] = '  ' . $k . ': ' . e($v);
    }
}
$body[] = '';
$body[] = 'Payload (JSON):';
// Escaped like every other field, but quotes are left readable in the JSON dump.
$body[] = htmlspecialchars(
    json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) ?: '{}',
    ENT_NOQUOTES | ENT_SUBSTITUTE,
    'UTF-8'
);

send_mail($notifyTo, $subject, implode("\n", $body), $mailFrom, $lead['email']);

// Confirmation to the lead (readiness and AI plan only). No attachment.
// Sent only if the address is not suppressed, passes the address check and was not emailed
// by this form in the last 24 hours.
if (($lead['type'] === 'readiness' || $lead['type'] === 'ai-plan')
    && guard_may_email_visitor($lead['type'], $lead['email'])) {
    $first = explode(' ', $lead['name'])[0];
    $c = [];
    $c[] = 'Hello ' . e($first) . ',';
    $c[] = '';
    if ($lead['type'] === 'readiness') {
        $cSubject = 'Your AI transformation readiness result from 3D7';
        $c[] = 'Thank you for taking the 3D7 AI transformation readiness check. Here is a summary of your result:';
        $c[] = '';
        foreach (readiness_lines($payload) as $l) {
            $c[] = e($l);
        }
        $c[] = '';
        $c[] = 'Your full plan, with actions for each area and a suggested 90-day sequence, is ready to download on the results page.';
    } else {
        $cSubject = 'Your AI plan from 3D7';
        $title = lead_line($payload['businessName'] ?? '', 200);
        $c[] = 'Thank you for using the 3D7 AI plan tool. Your plan' . ($title !== '' ? ' for ' . e($title) : '') . ' is ready to download on the results page.';
    }
    $c[] = '';
    $c[] = 'If you would like to go through it with us, book a 30-minute call:';
    $c[] = CALENDLY_URL;
    $c[] = '';
    $c[] = 'Richard Awe';
    $c[] = '3D7 Technologies Limited, Manchester, United Kingdom';
    $c[] = 'https://3d7tech.com/';
    $c[] = '';
    $c[] = 'You are receiving this because you asked for your plan on 3d7tech.com. To stop updates from us, reply to this email and say so.';
    send_mail($lead['email'], $cSubject, implode("\n", $c), $mailFrom, $notifyTo);
}

// ---- HubSpot (optional) ----------------------------------------------------

function hubspot_request(string $method, string $url, string $token, array $body): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST  => $method,
        CURLOPT_POSTFIELDS     => json_encode($body),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT        => 5,
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            'Authorization: Bearer ' . $token,
        ],
    ]);
    $resp = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    return [$code, $resp, $err];
}

$hubspotToken = api_env('HUBSPOT_TOKEN');
if ($hubspotToken !== '' && function_exists('curl_init')) {
    try {
        $parts = preg_split('/\s+/', $lead['name'], 2);
        $props = ['email' => $lead['email'], 'firstname' => $parts[0] ?? $lead['name']];
        if (!empty($parts[1])) {
            $props['lastname'] = $parts[1];
        }
        if ($lead['company'] !== '') {
            $props['company'] = $lead['company'];
        }
        [$code, $resp, $err] = hubspot_request(
            'POST',
            'https://api.hubapi.com/crm/v3/objects/contacts',
            $hubspotToken,
            ['properties' => $props + ['lifecyclestage' => 'lead']]
        );
        if ($code === 409) {
            // Contact exists: update by email. Leave lifecyclestage alone, because HubSpot
            // refuses to move a contact backwards (for example from customer to lead).
            [$code, $resp, $err] = hubspot_request(
                'PATCH',
                'https://api.hubapi.com/crm/v3/objects/contacts/' . rawurlencode($lead['email']) . '?idProperty=email',
                $hubspotToken,
                ['properties' => $props]
            );
        }
        if ($code < 200 || $code >= 300) {
            error_log('[3d7 lead] HubSpot upsert failed: HTTP ' . $code . ' ' . $err . ' ' . substr((string) $resp, 0, 300));
        }
    } catch (Throwable $t) {
        error_log('[3d7 lead] HubSpot error: ' . $t->getMessage());
    }
}

api_json(200, ['ok' => true]);
