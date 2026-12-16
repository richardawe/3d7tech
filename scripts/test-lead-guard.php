<?php
/**
 * Tests for the lead form protections (api/lib/guard.php and api/v1/lead.php).
 *
 *   php scripts/test-lead-guard.php
 *
 * Runs offline. Part 1 calls the guard functions directly. Part 2 starts PHP's built-in server
 * on api/ with a fake sendmail that records every message to a file instead of sending it, and
 * stand-ins for the Turnstile check and DNS (test-only hooks set by an auto_prepend_file).
 * Nothing is emailed and nothing outside a temporary directory is written.
 */

error_reporting(E_ALL);
ini_set('display_errors', '1');

$root = dirname(__DIR__);
$tmp = sys_get_temp_dir() . '/3d7-lead-guard-' . getmypid() . '-' . bin2hex(random_bytes(3));
mkdir($tmp, 0700, true);

$passed = 0;
$failed = 0;
function check(bool $cond, string $name): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "ok   $name\n";
    } else {
        $failed++;
        echo "FAIL $name\n";
    }
}

function rrmdir(string $dir): void
{
    foreach (glob($dir . '/{,.}*', GLOB_BRACE) ?: [] as $f) {
        if (in_array(basename($f), ['.', '..'], true)) {
            continue;
        }
        is_dir($f) ? rrmdir($f) : unlink($f);
    }
    @rmdir($dir);
}

// ---- Fake DNS and Turnstile, shared by both parts -------------------------------------------

$hooks = <<<'PHP'
<?php
// Test-only stand-ins, loaded with auto_prepend_file. Never deployed.
$GLOBALS['__guard_dns'] = function (string $host, int $type) {
    $host = rtrim(strtolower($host), '.');
    $zones = [
        'good-mail.test'  => [DNS_MX => [['target' => 'mx.good-mail.test', 'pri' => 10]]],
        'other-mail.test' => [DNS_MX => [['target' => 'mx.other-mail.test', 'pri' => 10]]],
        'a-only.test'     => [DNS_MX => [], DNS_A => [['ip' => '192.0.2.10']]],
        'null-mx.test'    => [DNS_MX => [['target' => '', 'pri' => 0]]],
        'no-records.test' => [DNS_MX => [], DNS_A => [], DNS_AAAA => []],
    ];
    if (!isset($zones[$host])) {
        return false; // DNS error
    }
    return $zones[$host][$type] ?? [];
};
$GLOBALS['__guard_http_post'] = function (string $url, array $fields) {
    $log = getenv('GUARD_TEST_VERIFY_LOG');
    if ($log) {
        file_put_contents($log, $url . ' ' . (($fields['secret'] ?? '') !== '' ? 'secret' : 'nosecret') . "\n", FILE_APPEND);
    }
    if (($fields['response'] ?? '') === 'unreachable') {
        return null;
    }
    $ok = ($fields['response'] ?? '') === 'good-token';
    return json_encode($ok ? ['success' => true] : ['success' => false, 'error-codes' => ['invalid-input-response']]);
};
PHP;
file_put_contents("$tmp/hooks.php", $hooks);

// ---- Part 1: guard functions ---------------------------------------------------------------

echo "# Part 1: guard functions\n";
putenv("LEADS_DIR=$tmp/unit");
putenv('TURNSTILE_SECRET_KEY');
putenv('LEAD_HOURLY_CAP');
require "$tmp/hooks.php";
require $root . '/api/lib/guard.php';

check(guard_address_ok('someone@good-mail.test'), 'address with MX passes');
check(guard_address_ok('Someone@A-Only.test'), 'address with only an A record passes (fallback)');
check(!guard_address_ok('someone@null-mx.test'), 'null MX domain is refused');
check(!guard_address_ok('someone@no-records.test'), 'domain with no MX, A or AAAA is refused');
check(!guard_address_ok('someone@dns-error.test'), 'DNS error means do not send');
check(!guard_address_ok('someone@mailinator.com'), 'disposable domain is refused');
check(!guard_address_ok('someone@eu.mailinator.com'), 'subdomain of a disposable domain is refused');
check(!guard_address_ok('not-an-address'), 'bad syntax is refused');
check(!guard_address_ok("a@good-mail.test\r\nBcc: x@good-mail.test"), 'header injection is refused');
check(!guard_address_ok('a@localhost'), 'domain without a dot is refused');

check(guard_turnstile_ok(''), 'no secret set: token check skipped');
putenv('TURNSTILE_SECRET_KEY=YOUR-TURNSTILE-SECRET-HERE');
check(guard_turnstile_ok(''), 'placeholder secret from config.example.php counts as unset');
putenv('TURNSTILE_SECRET_KEY=test-secret-not-real');
check(!guard_turnstile_ok(''), 'secret set, missing token is refused');
check(!guard_turnstile_ok('bad-token'), 'secret set, rejected token is refused');
check(!guard_turnstile_ok('unreachable'), 'secret set, Cloudflare unreachable is refused');
check(guard_turnstile_ok('good-token'), 'secret set, good token passes');
putenv('TURNSTILE_SECRET_KEY');

check(guard_hourly_cap() === 30, 'hourly cap defaults to 30');
putenv('LEAD_HOURLY_CAP=abc');
check(guard_hourly_cap() === 30, 'bad hourly cap value falls back to 30');
putenv('LEAD_HOURLY_CAP=2');
check(guard_hourly_cap() === 2, 'hourly cap can be set');
check(guard_hourly_ok('unit') && guard_hourly_ok('unit') && !guard_hourly_ok('unit'), 'third submission over a cap of 2 is refused');
check(guard_hourly_ok('unit-other'), 'the cap is per form');
putenv('LEAD_HOURLY_CAP');

file_put_contents(api_data_dir() . 'suppressed-emails.txt', "# do not email\nGone@Good-Mail.test\n" . hash('sha256', 'hashed@good-mail.test') . "\n");
check(guard_is_suppressed('gone@good-mail.test'), 'suppressed address matches, case ignored');
check(guard_is_suppressed('hashed@good-mail.test'), 'suppressed sha256 entry matches');
check(!guard_is_suppressed('fine@good-mail.test'), 'other addresses are not suppressed');
check(!guard_may_email_visitor('unit', 'gone@good-mail.test'), 'suppressed address is not emailed');
check(guard_may_email_visitor('unit', 'fine@good-mail.test'), 'first email to an address is allowed');
check(!guard_may_email_visitor('unit', 'FINE@good-mail.test'), 'second email within 24 hours is refused, case ignored');
check(guard_may_email_visitor('unit-other', 'fine@good-mail.test'), 'the daily marker is per form');
check(!guard_may_email_visitor('unit', 'bad@mailinator.com'), 'invalid address is not emailed');

// ---- Part 2: the real endpoint over HTTP ----------------------------------------------------

echo "# Part 2: api/v1/lead.php over HTTP\n";

$fakeSendmail = <<<'PHP'
<?php
// Records each message instead of sending it: one JSON line with To and Subject.
$msg = stream_get_contents(STDIN);
preg_match('/^To:\s*(.+)$/mi', $msg, $to);
preg_match('/^Subject:\s*(.+)$/mi', $msg, $subj);
file_put_contents($argv[1], json_encode(['to' => trim($to[1] ?? ''), 'subject' => trim($subj[1] ?? '')]) . "\n", FILE_APPEND | LOCK_EX);
PHP;
file_put_contents("$tmp/fake-sendmail.php", $fakeSendmail);

/** Start php -S on api/. Returns [process, port, data dir, mail log, server log]. */
function start_server(string $name, array $env): array
{
    global $root, $tmp;
    $dir = "$tmp/$name";
    mkdir("$dir/data", 0700, true);
    $mailLog = "$dir/mail.jsonl";
    touch($mailLog);
    $port = 0;
    $s = stream_socket_server('tcp://127.0.0.1:0');
    $port = (int) substr(strrchr(stream_socket_get_name($s, false), ':'), 1);
    fclose($s);
    $cmd = [
        PHP_BINARY,
        '-d', 'sendmail_path=' . PHP_BINARY . ' ' . "$tmp/fake-sendmail.php" . ' ' . $mailLog,
        '-d', 'auto_prepend_file=' . "$tmp/hooks.php",
        '-S', "127.0.0.1:$port",
        '-t', $root . '/api',
    ];
    $fullEnv = array_merge(getenv(), [
        'LEADS_DIR' => "$dir/data",
        'LEAD_NOTIFY_EMAIL' => 'notify@good-mail.test',
        'MAIL_FROM' => 'noreply@good-mail.test',
        'GUARD_TEST_VERIFY_LOG' => "$dir/verify.log",
    ], $env);
    foreach (['TURNSTILE_SECRET_KEY', 'LEAD_HOURLY_CAP', 'HUBSPOT_TOKEN'] as $k) {
        if (!array_key_exists($k, $env)) {
            unset($fullEnv[$k]);
        }
    }
    $proc = proc_open($cmd, [0 => ['file', '/dev/null', 'r'], 1 => ['file', "$dir/server.log", 'a'], 2 => ['file', "$dir/server.log", 'a']], $pipes, null, $fullEnv);
    for ($i = 0; $i < 50; $i++) {
        $c = @fsockopen('127.0.0.1', $port, $errno, $errstr, 0.1);
        if ($c) {
            fclose($c);
            break;
        }
        usleep(100000);
    }
    return [$proc, $port, "$dir/data", $mailLog, "$dir/server.log"];
}

/** POST a lead. Clears the per-IP limit first, because every test request comes from 127.0.0.1. */
function post_lead(array $srv, array $fields): array
{
    [, $port, $data] = $srv;
    @unlink("$data/ratelimit-lead.json");
    $body = json_encode($fields + [
        'name' => 'Test Visitor',
        'company' => 'Test Ltd',
        'consent' => true,
        'website' => '',
        'startedAt' => (int) round(microtime(true) * 1000) - 10000,
        'payload' => ['scores' => ['overall' => 'Ready', 'total' => 20]],
    ]);
    $ctx = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Content-Type: application/json\r\n",
        'content' => $body,
        'ignore_errors' => true,
        'timeout' => 10,
    ]]);
    $resp = file_get_contents("http://127.0.0.1:$port/v1/lead.php", false, $ctx);
    $status = 0;
    foreach ($http_response_header ?? [] as $h) {
        if (preg_match('#^HTTP/\S+\s+(\d+)#', $h, $m)) {
            $status = (int) $m[1];
        }
    }
    return [$status, json_decode((string) $resp, true)];
}

function mails(array $srv): array
{
    $lines = file($srv[3], FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [];
    return array_map(fn($l) => json_decode($l, true), $lines);
}
function mails_to(array $srv, string $to): int
{
    return count(array_filter(mails($srv), fn($m) => strcasecmp($m['to'], $to) === 0));
}
function leads(array $srv): int
{
    $f = $srv[2] . '/leads.jsonl';
    return is_file($f) ? count(file($f, FILE_SKIP_EMPTY_LINES)) : 0;
}
function is_neutral(array $r): bool
{
    return $r[0] === 200 && $r[1] === ['ok' => true];
}

// A: Turnstile secret set, default hourly cap.
$a = start_server('with-secret', ['TURNSTILE_SECRET_KEY' => 'test-secret-not-real']);

$m0 = count(mails($a));
$r = post_lead($a, ['type' => 'readiness', 'email' => 'first@good-mail.test', 'turnstileToken' => 'good-token']);
check(is_neutral($r), 'normal readiness sign-up gets {"ok":true}');
check(leads($a) === 1, 'normal sign-up is saved');
check(mails_to($a, 'first@good-mail.test') === 1, 'normal sign-up sends one email to the visitor');
check(mails_to($a, 'notify@good-mail.test') === 1, 'normal sign-up sends one notification');
check(count(mails($a)) - $m0 === 2, 'normal sign-up sends two emails in all');
check(is_file(dirname($a[2]) . '/verify.log') && strpos((string) file_get_contents(dirname($a[2]) . '/verify.log'), 'https://challenges.cloudflare.com/turnstile/v0/siteverify secret') === 0, 'token is checked at Cloudflare siteverify with the secret');

$r = post_lead($a, ['type' => 'contact', 'email' => 'contact@good-mail.test', 'message' => 'Hello', 'turnstileToken' => 'good-token']);
check(is_neutral($r) && leads($a) === 2 && mails_to($a, 'notify@good-mail.test') === 2 && mails_to($a, 'contact@good-mail.test') === 0, 'contact form: saved, one notification, no visitor email (as before)');

$before = [count(mails($a)), leads($a)];
$r = post_lead($a, ['type' => 'readiness', 'email' => 'notoken@good-mail.test']);
check(is_neutral($r) && count(mails($a)) === $before[0] && leads($a) === $before[1], 'no token: same answer, nothing saved, no email');
$r = post_lead($a, ['type' => 'readiness', 'email' => 'badtoken@good-mail.test', 'turnstileToken' => 'bad-token']);
check(is_neutral($r) && count(mails($a)) === $before[0] && leads($a) === $before[1], 'bad token: same answer, nothing saved, no email');
$r = post_lead($a, ['type' => 'contact', 'email' => 'notoken@good-mail.test', 'message' => 'Hi']);
check(is_neutral($r) && count(mails($a)) === $before[0] && leads($a) === $before[1], 'contact form, no token: same answer, nothing saved, no email');

$before = [mails_to($a, 'first@good-mail.test'), leads($a), mails_to($a, 'notify@good-mail.test')];
$r = post_lead($a, ['type' => 'readiness', 'email' => 'First@Good-Mail.test', 'turnstileToken' => 'good-token']);
check(is_neutral($r), 'repeat within a day gets the same answer');
check(mails_to($a, 'first@good-mail.test') === $before[0], 'repeat within a day sends nothing to the visitor');
check(leads($a) === $before[1] + 1 && mails_to($a, 'notify@good-mail.test') === $before[2] + 1, 'repeat is still saved and notified to 3D7');
$r = post_lead($a, ['type' => 'ai-plan', 'email' => 'first@good-mail.test', 'turnstileToken' => 'good-token', 'payload' => ['businessName' => 'Test']]);
check(is_neutral($r) && mails_to($a, 'first@good-mail.test') === $before[0] + 1, 'a different form may email the same address once');

foreach (['disp@mailinator.com' => 'disposable', 'x@null-mx.test' => 'null MX', 'x@dns-error.test' => 'DNS error', 'x@no-records.test' => 'no mail records'] as $addr => $why) {
    $n = leads($a);
    $r = post_lead($a, ['type' => 'readiness', 'email' => $addr, 'turnstileToken' => 'good-token']);
    check(is_neutral($r) && mails_to($a, $addr) === 0 && leads($a) === $n + 1, "invalid address ($why): same answer, saved, no visitor email");
}
$n = count(mails($a));
$r = post_lead($a, ['type' => 'readiness', 'email' => 'not-an-address', 'turnstileToken' => 'good-token']);
check($r[0] === 400 && count(mails($a)) === $n, 'bad syntax: existing "valid email" message, no email');

file_put_contents($a[2] . '/suppressed-emails.txt', "unsub@good-mail.test\n");
$n = leads($a);
$r = post_lead($a, ['type' => 'readiness', 'email' => 'Unsub@good-mail.test', 'turnstileToken' => 'good-token']);
check(is_neutral($r) && mails_to($a, 'unsub@good-mail.test') === 0 && leads($a) === $n + 1, 'unsubscribed address: same answer, saved, no visitor email');

// B: hourly cap. A fresh server so the count starts at zero.
$b = start_server('hourly-cap', ['TURNSTILE_SECRET_KEY' => 'test-secret-not-real']);
$allOk = true;
for ($i = 1; $i <= 30; $i++) {
    $addr = "cap$i@" . ($i % 2 ? 'good-mail.test' : 'other-mail.test');
    $r = post_lead($b, ['type' => 'readiness', 'email' => $addr, 'turnstileToken' => 'good-token']);
    $allOk = $allOk && is_neutral($r) && mails_to($b, $addr) === 1;
}
check($allOk && leads($b) === 30 && count(mails($b)) === 60, '30 sign-ups in an hour from new addresses are saved and emailed');
$r = post_lead($b, ['type' => 'readiness', 'email' => 'cap31@good-mail.test', 'turnstileToken' => 'good-token']);
check(is_neutral($r), '31st sign-up in an hour gets the same answer');
check(count(mails($b)) === 60 && leads($b) === 30, '31st sign-up in an hour: no email, nothing saved');
check(substr_count((string) file_get_contents($b[4]), 'hourly cap reached for form readiness') === 1, '31st sign-up writes one log line');
$r = post_lead($b, ['type' => 'contact', 'email' => 'other@good-mail.test', 'message' => 'Hi', 'turnstileToken' => 'good-token']);
check(is_neutral($r) && leads($b) === 31 && count(mails($b)) === 61, 'the cap is per form: the contact form still works');

// C: no Turnstile secret yet (the state right after the code deploys).
$c = start_server('no-secret', []);
$r = post_lead($c, ['type' => 'readiness', 'email' => 'early@good-mail.test']);
check(is_neutral($r) && leads($c) === 1 && mails_to($c, 'early@good-mail.test') === 1, 'no secret set: sign-up without a token still works');
post_lead($c, ['type' => 'contact', 'email' => 'early2@good-mail.test', 'message' => 'Hi']);
check(substr_count((string) file_get_contents($c[4]), 'TURNSTILE_SECRET_KEY is not set') === 1, 'no secret set: one warning in the log, not one per request');
check(strpos((string) file_get_contents($c[4]) . (string) file_get_contents($a[4]), 'test-secret-not-real') === false, 'the secret never appears in the log');

foreach ([$a, $b, $c] as $srv) {
    proc_terminate($srv[0]);
    proc_close($srv[0]);
}
rrmdir($tmp);

echo "\n$passed passed, $failed failed\n";
exit($failed ? 1 : 0);
