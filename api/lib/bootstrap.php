<?php
/**
 * Shared helpers for the 3d7tech.com API endpoints.
 *
 * Secrets and settings come from the server environment (SetEnv lines in
 * public_html/api/.htaccess, which exists only on the server). Nothing secret is stored in the repo.
 */

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === realpath(__FILE__)) {
    http_response_code(404);
    exit;
}

/**
 * Read a server setting. Apache's SetEnv values can arrive as REDIRECT_<NAME> after a rewrite
 * (for example /api/v1/generate-workflow -> generate-workflow.php), so check those too.
 */
function api_env(string $name): string
{
    foreach ([$name, 'REDIRECT_' . $name, 'REDIRECT_REDIRECT_' . $name] as $key) {
        $v = getenv($key);
        if ($v !== false && $v !== '') {
            return (string) $v;
        }
        if (isset($_SERVER[$key]) && $_SERVER[$key] !== '') {
            return (string) $_SERVER[$key];
        }
    }
    return '';
}

/** Origins allowed to call the API from a browser. */
function api_allowed_origins(): array
{
    $origins = ['https://3d7tech.com'];
    $extra = api_env('CORS_EXTRA_ORIGINS'); // comma-separated, for local testing only
    if ($extra !== '') {
        foreach (explode(',', $extra) as $o) {
            $o = trim($o);
            if ($o !== '') {
                $origins[] = $o;
            }
        }
    }
    return $origins;
}

/**
 * Send CORS headers for allowed origins and answer preflight requests with 204.
 * Returns false when the request came from a browser on a different origin.
 */
function api_cors(string $methods = 'POST, OPTIONS', string $headers = 'Content-Type'): bool
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $allowed = $origin === '' || in_array($origin, api_allowed_origins(), true);

    header('Vary: Origin');
    if ($origin !== '' && $allowed) {
        header('Access-Control-Allow-Origin: ' . $origin);
        header('Access-Control-Allow-Methods: ' . $methods);
        header('Access-Control-Allow-Headers: ' . $headers);
        header('Access-Control-Max-Age: 600');
    }

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code($allowed ? 204 : 403);
        exit;
    }
    return $allowed;
}

/**
 * Directory for lead files and rate-limit state.
 * LEADS_DIR should point outside the web root on the server. The fallback api/data/ is
 * protected by api/data/.htaccess.
 */
function api_data_dir(): string
{
    $dir = api_env('LEADS_DIR');
    if ($dir === '') {
        $dir = __DIR__ . '/../data';
    }
    $dir = rtrim($dir, '/');
    if (!is_dir($dir)) {
        @mkdir($dir, 0750, true);
    }
    return $dir . '/';
}

/** One-way hash of the client IP, so we never store raw IP addresses. */
function api_ip_hash(): string
{
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    $salt = api_env('IP_HASH_SALT');
    if ($salt === '') {
        $salt = '3d7tech:' . (php_uname('n') ?: 'host');
    }
    return substr(hash('sha256', $salt . '|' . $ip), 0, 32);
}

/**
 * Sliding-window rate limit stored as JSON in the data dir, with flock.
 * Returns true when the request is allowed (and records it), false when over the limit.
 */
function api_rate_limit(string $bucket, string $key, int $max, int $windowSeconds): bool
{
    $file = api_data_dir() . 'ratelimit-' . preg_replace('/[^a-z0-9_-]/i', '', $bucket) . '.json';
    $fp = @fopen($file, 'c+');
    if (!$fp) {
        error_log("[3d7 api] rate limit file not writable: $file");
        return true; // fail open rather than block real visitors
    }
    try {
        flock($fp, LOCK_EX);
        $raw = stream_get_contents($fp);
        $data = json_decode($raw ?: '{}', true);
        if (!is_array($data)) {
            $data = [];
        }
        $now = time();
        $cutoff = $now - $windowSeconds;
        foreach ($data as $k => $times) {
            $data[$k] = array_values(array_filter((array) $times, fn($t) => is_int($t) && $t > $cutoff));
            if (!$data[$k]) {
                unset($data[$k]);
            }
        }
        $count = count($data[$key] ?? []);
        $allowed = $count < $max;
        if ($allowed) {
            $data[$key][] = $now;
        }
        ftruncate($fp, 0);
        rewind($fp);
        fwrite($fp, json_encode($data));
        fflush($fp);
        return $allowed;
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
}

/** Append one line to a file under an exclusive lock. */
function api_append_line(string $file, string $line): bool
{
    $fp = @fopen($file, 'a');
    if (!$fp) {
        return false;
    }
    $ok = false;
    if (flock($fp, LOCK_EX)) {
        $ok = fwrite($fp, $line . "\n") !== false;
        fflush($fp);
        flock($fp, LOCK_UN);
    }
    fclose($fp);
    @chmod($file, 0640);
    return $ok;
}

function api_json(int $status, array $body): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
