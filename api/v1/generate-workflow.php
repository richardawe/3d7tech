<?php
error_reporting(0);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

require_once __DIR__ . '/../lib/bootstrap.php';
header('X-Content-Type-Options: nosniff');

// Time budget: the website fetch (up to 6 seconds) plus the model chain (up to about 28 seconds,
// about 10 seconds per model) must finish in about 34 seconds, so the visitor sees a friendly
// message rather than a gateway timeout.
const WORKFLOW_FETCH_BUDGET_SECONDS = 6;
const WORKFLOW_CHAIN_BUDGET_SECONDS = 28;
const WORKFLOW_BUDGET_SECONDS = WORKFLOW_FETCH_BUDGET_SECONDS + WORKFLOW_CHAIN_BUDGET_SECONDS;
$workflowDeadline = microtime(true) + WORKFLOW_BUDGET_SECONDS;
@set_time_limit(WORKFLOW_BUDGET_SECONDS + 10);

/** Whole seconds left before the deadline (never negative). */
function workflow_seconds_left(): float
{
    global $workflowDeadline;
    return max(0.0, $workflowDeadline - microtime(true));
}

// Only the 3d7tech.com front end may call this from a browser.
$originOk = api_cors('POST, OPTIONS', 'Content-Type');
header('Content-Type: application/json');

$configFile = __DIR__ . '/../config.php';
if (file_exists($configFile)) {
    require_once $configFile;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

if (!$originOk) {
    http_response_code(403);
    echo json_encode(['error' => 'Request not allowed']);
    exit;
}

$raw   = file_get_contents('php://input');
$input = json_decode($raw, true);

if (!$input) {
    http_response_code(400);
    echo json_encode(['error' => 'Invalid request body']);
    exit;
}

$url          = trim($input['url']          ?? '');
$description  = trim($input['description']  ?? '');
$businessName = trim($input['businessName'] ?? '');
$businessType = trim($input['businessType'] ?? '');
$revenueGoal  = trim($input['revenueGoal']  ?? 'more_leads');
$notes        = trim($input['notes']        ?? '');

if ($url === '' && $description === '') {
    http_response_code(400);
    echo json_encode(['error' => 'Provide a website URL or business description']);
    exit;
}

// Data directory: LEADS_DIR (outside the web root) if set, otherwise api/data/ (protected by .htaccess)
$dataDir = api_data_dir();

// Per-IP rate limiting: max 10 requests per hour (keyed on a hash of the IP)
if (!api_rate_limit('workflow', api_ip_hash(), 10, 3600)) {
    http_response_code(429);
    echo json_encode(['error' => 'Rate limit exceeded. Please try again in an hour.']);
    exit;
}

/**
 * Is this URL safe for the server to fetch? Only http(s) to public IP addresses, so a visitor
 * cannot make the server request internal services (for example Ollama on 127.0.0.1).
 * Returns [host, port, ip] to pin the connection to, or null.
 */
function workflow_safe_target(string $url): ?array
{
    $parts = parse_url($url);
    if (!$parts || !in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true) || empty($parts['host'])) {
        return null;
    }
    $host = strtolower(trim($parts['host'], '[]'));
    $port = (int) ($parts['port'] ?? (strtolower($parts['scheme']) === 'https' ? 443 : 80));
    if (!in_array($port, [80, 443], true)) {
        return null;
    }
    $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
    if (!$ips) {
        return null;
    }
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return null;
        }
    }
    return [$host, $port, $ips[0]];
}

/** Fetch a public web page, following up to 3 redirects, checking every hop. */
function workflow_fetch(string $url): string
{
    $fetchDeadline = microtime(true) + WORKFLOW_FETCH_BUDGET_SECONDS;
    for ($hop = 0; $hop <= 3; $hop++) {
        $left = $fetchDeadline - microtime(true);
        if ($left < 1) {
            return '';
        }
        $target = workflow_safe_target($url);
        if (!$target) {
            return '';
        }
        [$host, $port, $ip] = $target;
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL            => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT_MS     => (int) ($left * 1000),
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_PROTOCOLS      => CURLPROTO_HTTP | CURLPROTO_HTTPS,
            CURLOPT_RESOLVE        => [$host . ':' . $port . ':' . $ip],
            CURLOPT_MAXFILESIZE    => 3000000,
            CURLOPT_USERAGENT      => 'Mozilla/5.0 (compatible; RevenueWorkflowBot/1.0)',
            CURLOPT_HTTPHEADER     => ['Accept-Language: en-GB,en;q=0.9'],
        ]);
        $html = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $next = (string) curl_getinfo($ch, CURLINFO_REDIRECT_URL);
        curl_close($ch);
        if ($code >= 300 && $code < 400 && $next !== '') {
            $url = $next;
            continue;
        }
        return is_string($html) ? $html : '';
    }
    return '';
}

// Fetch website text if URL provided
$websiteContent = '';
if ($url !== '') {
    $html = workflow_fetch($url);

    if ($html && strlen($html) > 100) {
        $text = preg_replace('/<script[^>]*>.*?<\/script>/si', '', $html);
        $text = preg_replace('/<style[^>]*>.*?<\/style>/si', '', $text);
        $text = preg_replace('/<!--.*?-->/s', '', $text);
        $text = strip_tags($text);
        $text = preg_replace('/\s+/', ' ', $text);
        $websiteContent = trim(substr($text, 0, 4000));
    }
}

// Build context
$parts = [];
if ($businessName !== '') $parts[] = "Business name: {$businessName}";
if ($businessType !== '') $parts[] = "Industry/type: {$businessType}";
if ($websiteContent !== '') {
    $parts[] = "Website content extracted from {$url}:\n{$websiteContent}";
} elseif ($description !== '') {
    $parts[] = "Business description: {$description}";
}
if ($notes !== '') $parts[] = "Additional notes: {$notes}";
$context = implode("\n\n", $parts);

$goalLabels = [
    'more_leads'          => 'generate more qualified leads',
    'more_bookings'       => 'convert more enquiries to booked jobs',
    'more_quotes'         => 'increase quote volume and close rate',
    'more_repeat_revenue' => 'grow repeat revenue and customer lifetime value',
];
$goalText = $goalLabels[$revenueGoal] ?? 'generate more revenue';

$prompt = <<<PROMPT
You are a senior revenue operations consultant at a UK firm. Analyse the business below and design their optimal revenue workflow to achieve the goal: {$goalText}.

Write all text in British English (UK spelling and usage): for example "organise", "optimise", "prioritise", "analyse", "centre", "behaviour", "programme", "enquiry". Write to the business owner as "you".

BUSINESS CONTEXT:
{$context}

Return ONLY a valid JSON object — no surrounding text, no markdown fences. Use exactly this structure:
{
  "business_name": "inferred or provided business name",
  "current_workflow_summary": "one paragraph describing the apparent current lead-to-cash flow based on the website or description",
  "recommended_workflow_summary": "one paragraph describing the improved revenue workflow you recommend",
  "mermaid_code": "complete Mermaid flowchart using flowchart TD syntax with 6-10 nodes and alphanumeric-only node IDs",
  "revenue_levers": ["lever 1", "lever 2", "lever 3", "lever 4"],
  "implementation_notes": "2-3 sentences on the highest-priority first steps to implement this workflow"
}

Mermaid example:
flowchart TD
    A[Website Visitor] --> B[Lead Capture]
    B --> C[Auto Email Sequence]
    C --> D[Discovery Call]
    D --> E[Quote Sent]
    E --> F[Booking Confirmed]
    F --> G[Service Delivered]
    G --> H[Review Request]
    H --> I[Retention Campaign]
    I --> B

Rules: mermaid_code must use only alphanumeric node IDs; node labels must contain NO parentheses — write "SQL Handoff" not "SQL (Handoff)"; keep the diagram to 6-8 nodes maximum; revenue_levers must be an array of 3-5 strings; use British English in every text field; output nothing outside the JSON object.
PROMPT;

$apiKey = defined('OPENROUTER_API_KEY') ? OPENROUTER_API_KEY : api_env('OPENROUTER_API_KEY');
if (!$apiKey) {
    http_response_code(500);
    echo json_encode(['error' => 'AI service not configured (missing OPENROUTER_API_KEY)']);
    exit;
}

// Models are server settings (SetEnv in public_html/api/.htaccess):
//   OPENROUTER_MODEL             primary model
//   OPENROUTER_FALLBACK_MODEL    tried next if the primary runs out of tokens, returns nothing,
//                                is rate-limited, errors upstream or times out
//   OPENROUTER_FALLBACK_MODEL_2  second fallback, tried the same way if the first fallback fails
// openai/gpt-oss-120b:free was withdrawn by OpenRouter in Nov 2026. The second fallback is from a
// different provider, so one provider's rate limit does not stop every model in the chain.
const OPENROUTER_DEFAULT_MODEL = 'particle-ai/particle-1:free';
const OPENROUTER_DEFAULT_FALLBACK_MODEL = 'dots-studio/dots-3-note-preview:free';
const OPENROUTER_DEFAULT_FALLBACK_MODEL_2 = 'nvidia/nemotron-3.5-lightning:free';
// Enough for the full JSON plan (roughly 1,000-2,000 tokens) with room to spare if a model
// reasons despite effort "none".
const OPENROUTER_MAX_TOKENS = 8192;
// Each model call may run for at most about 10 seconds, so a slow model hands over to the next one
// in good time.
const OPENROUTER_ATTEMPT_SECONDS = 10;
// At most this many model calls per request (primary and two fallbacks, or one retry when only one
// distinct model is configured), all inside the 28-second chain budget. A retry of the same model
// waits about 2 seconds first.
const OPENROUTER_MAX_ATTEMPTS = 3;
const OPENROUTER_RETRY_DELAY_SECONDS = 2;
// Do not start a model call with less time than this left. Low enough that the second fallback
// still gets a try (about 8 seconds) after two 10-second timeouts.
const OPENROUTER_MIN_ATTEMPT_SECONDS = 3;

/**
 * Spend guard: only ":free" models unless Richard has approved spend (SetEnv OPENROUTER_ALLOW_PAID 1).
 * openrouter/free (a random-model router) is never used.
 */
function workflow_pick_model(string $envName, string $default): string
{
    $model = trim(api_env($envName));
    if ($model === '') {
        return $default;
    }
    if ($model === 'openrouter/free') {
        error_log('[3d7 workflow] ' . $envName . ' "openrouter/free" is not allowed; using ' . $default);
        return $default;
    }
    if (substr($model, -5) !== ':free' && api_env('OPENROUTER_ALLOW_PAID') !== '1') {
        error_log('[3d7 workflow] ' . $envName . ' "' . $model . '" is not a :free model and OPENROUTER_ALLOW_PAID is not 1; using ' . $default);
        return $default;
    }
    return $model;
}

/**
 * US to UK spelling in model text: organize -> organise, optimization -> optimisation, analyze ->
 * analyse, and inquiry -> enquiry (Inquiries -> Enquiries, INQUIRIES -> ENQUIRIES). Case-insensitive,
 * and the original capitalisation is kept. Leaves alone words where "ize" is not the verb suffix (size,
 * resize, prize, seize, maize, capsize, ...), URLs, email addresses and anything joined to digits,
 * underscores or other identifier characters.
 */
function workflow_british(string $text): string
{
    return (string) preg_replace_callback(
        '~(?:https?://|www\.)\S+|\S+@\S+\.\S+|(?<![\w/.#@-])[A-Za-z]+(?:-[A-Za-z]+)*(?![\w/@])~',
        static function (array $m): string {
            $token = $m[0];
            if (!preg_match('/^[A-Za-z-]+$/', $token)) {
                return $token; // URL or email address
            }
            return implode('-', array_map('workflow_british_word', explode('-', $token)));
        },
        $text
    );
}

function workflow_british_word(string $word): string
{
    $word = workflow_british_enquiry($word);
    $suffixes = 'e|es|ed|ing|er|ers|ation|ations|ational|able|ability';
    if (!preg_match('/^([a-z]+)([iy])z(' . $suffixes . ')$/i', $word, $m) || strlen($m[1]) < 2) {
        return $word;
    }
    $stem = strtolower($m[1]);
    // prize, seize, maize, baize: "ize" is part of the root, not the suffix.
    if (strtolower($m[2]) === 'i' && in_array($stem, ['pr', 'se', 'ma', 'ba'], true)) {
        return $word;
    }
    // A stem ending in "s" is the word "size" (size, resize, downsize, oversize, capsize ...),
    // except the -sise verbs below.
    if (strtolower($m[2]) === 'i' && substr($stem, -1) === 's'
        && !preg_match('/(emphas|synthes|hypothes|parenthes|fantas|metastas)$/', $stem)) {
        return $word;
    }
    $zPos = strlen($m[1]) + 1;
    $s = ctype_upper($word[$zPos]) ? 'S' : 's';
    return substr($word, 0, $zPos) . $s . substr($word, $zPos + 1);
}

/** inquiry/inquiries/inquire... -> enquiry/enquiries/enquire..., keeping the case of each letter. */
function workflow_british_enquiry(string $word): string
{
    return (string) preg_replace_callback(
        '/^i(?=nquir(?:y|ies|e|es|ed|ing|er|ers)$)/i',
        static function (array $m): string {
            return $m[0] === 'I' ? 'E' : 'e';
        },
        $word
    );
}

/** Apply workflow_british() to every text field except the Mermaid source and the business name. */
function workflow_british_plan(array $plan): array
{
    foreach ($plan as $key => $value) {
        if ($key === 'mermaid_code' || $key === 'business_name') {
            continue;
        }
        if (is_string($value)) {
            $plan[$key] = workflow_british($value);
        } elseif (is_array($value)) {
            $plan[$key] = array_map(static function ($v) { return is_string($v) ? workflow_british($v) : $v; }, $value);
        }
    }
    return $plan;
}

/** Turn model output into the workflow array, or null if it isn't usable JSON. */
function workflow_parse(string $raw): ?array
{
    // Strip markdown code fences (some models wrap output)
    $cleaned = preg_replace('/^```(?:json)?\s*/m', '', $raw);
    $cleaned = preg_replace('/^```\s*$/m', '', (string) $cleaned);
    $cleaned = trim((string) $cleaned);
    $workflow = json_decode($cleaned, true);
    // Fallback: extract outermost JSON object if the model added surrounding prose
    if (!is_array($workflow) && preg_match('/\{[\s\S]*\}/m', $cleaned, $m)) {
        $workflow = json_decode($m[0], true);
    }
    return is_array($workflow) && $workflow ? $workflow : null;
}

/**
 * One OpenRouter call. Returns ['workflow' => array|null, 'retry' => bool, 'status' => string, 'message' => string].
 * 'retry' is true when another model may succeed: finish_reason "length", empty content, 429,
 * an upstream 5xx, a timeout, or output that isn't parseable JSON.
 */
function workflow_call_model(string $model, string $prompt, string $apiKey, float $timeoutSeconds): array
{
    $payload = json_encode([
        'model'           => $model,
        'messages'        => [['role' => 'user', 'content' => $prompt]],
        'max_tokens'      => OPENROUTER_MAX_TOKENS,
        // Reasoning off. Reasoning tokens count against max_tokens, and with reasoning on the
        // free Nemotron models spent the whole budget and returned no content. exclude alone
        // would still spend the tokens, so effort "none" is what matters; exclude just keeps
        // any reasoning text out of the response.
        'reasoning'       => ['effort' => 'none', 'exclude' => true],
        // Ask for a JSON object. workflow_parse() still handles fences and surrounding prose.
        'response_format' => ['type' => 'json_object'],
    ]);

    $ch = curl_init();
    curl_setopt_array($ch, [
        CURLOPT_URL            => 'https://openrouter.ai/api/v1/chat/completions',
        CURLOPT_POST           => true,
        CURLOPT_POSTFIELDS     => $payload,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_TIMEOUT_MS     => (int) max(1000, $timeoutSeconds * 1000),
        CURLOPT_HTTPHEADER     => [
            'Content-Type: application/json',
            'Authorization: Bearer ' . $apiKey,
            'HTTP-Referer: https://3d7tech.com',
            'X-Title: 3D7 Tech Revenue Workflow Generator',
        ],
    ]);
    $resp    = curl_exec($ch);
    $http    = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $errno   = curl_errno($ch);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($errno || !is_string($resp) || $resp === '') {
        $timedOut = $errno === CURLE_OPERATION_TIMEDOUT;
        return ['workflow' => null, 'retry' => true, 'status' => $timedOut ? 'timeout' : 'network',
                'message' => 'curl ' . $errno . ' ' . $curlErr];
    }

    $data = json_decode($resp, true);
    $errCode = (int) ($data['error']['code'] ?? 0);
    $errMsg = $data['error']['message'] ?? '';
    if (!is_string($errMsg)) {
        $errMsg = '';
    }
    if ($http === 429 || $errCode === 429) {
        return ['workflow' => null, 'retry' => true, 'status' => 'rate_limited', 'message' => $errMsg ?: 'HTTP 429'];
    }
    if (!is_array($data) || isset($data['error']) || $http >= 400) {
        $upstream = $http >= 500 || $errCode >= 500;
        return ['workflow' => null, 'retry' => $upstream, 'status' => 'http_' . ($errCode ?: $http),
                'message' => $errMsg ?: substr($resp, 0, 300)];
    }

    $choice = $data['choices'][0] ?? [];
    $finish = (string) ($choice['finish_reason'] ?? '');
    $content = $choice['message']['content'] ?? null;
    if ($finish === 'length') {
        return ['workflow' => null, 'retry' => true, 'status' => 'finish_reason=length',
                'message' => 'completion_tokens=' . ($data['usage']['completion_tokens'] ?? '?')
                    . ' reasoning_tokens=' . ($data['usage']['completion_tokens_details']['reasoning_tokens'] ?? '?')];
    }
    if (!is_string($content) || trim($content) === '') {
        return ['workflow' => null, 'retry' => true, 'status' => 'empty_content finish_reason=' . ($finish ?: 'none'), 'message' => ''];
    }
    $workflow = workflow_parse($content);
    if (!$workflow) {
        return ['workflow' => null, 'retry' => true, 'status' => 'unparseable finish_reason=' . ($finish ?: 'none'),
                'message' => substr($content, 0, 200)];
    }
    return ['workflow' => $workflow, 'retry' => false, 'status' => 'ok finish_reason=' . ($finish ?: 'none'), 'message' => ''];
}

$primaryModel   = workflow_pick_model('OPENROUTER_MODEL', OPENROUTER_DEFAULT_MODEL);
$fallbackModel  = workflow_pick_model('OPENROUTER_FALLBACK_MODEL', OPENROUTER_DEFAULT_FALLBACK_MODEL);
$fallbackModel2 = workflow_pick_model('OPENROUTER_FALLBACK_MODEL_2', OPENROUTER_DEFAULT_FALLBACK_MODEL_2);

// The model chain gets about 28 seconds from here, and never runs past the whole-request deadline.
$workflowDeadline = min($workflowDeadline, microtime(true) + WORKFLOW_CHAIN_BUDGET_SECONDS);

$attempts = [];
$workflow = null;

// Try the primary model, then the first fallback, then the second, each for about 10 seconds. On a
// failure another call may fix (429, upstream 5xx, timeout, empty or unparseable output,
// finish_reason "length", or a model-specific 4xx such as a withdrawn model), move to the next
// free model straight away; if every configured model is the same one, retry it once after about
// 2 seconds. Auth and credit errors (401, 402, 403) are not retried. The whole chain stays inside
// about 28 seconds, then the visitor gets the friendly busy message.
$models = array_values(array_unique([$primaryModel, $fallbackModel, $fallbackModel2]));
$modelIndex = 0;
$retriedSame = false;
for ($try = 0; $try < OPENROUTER_MAX_ATTEMPTS; $try++) {
    // About 10 seconds per call, less if the chain is nearly out of time.
    $timeout = min(OPENROUTER_ATTEMPT_SECONDS, workflow_seconds_left() - 0.5);
    $model = $models[$modelIndex];
    $result = workflow_call_model($model, $prompt, $apiKey, $timeout);
    $attempts[] = [$model, $result];
    $workflow = $result['workflow'];
    if ($workflow) {
        break;
    }

    $fatal = in_array($result['status'], ['http_401', 'http_402', 'http_403'], true);
    $modelSpecific = !$result['retry'] && !$fatal && strpos($result['status'], 'http_4') === 0;
    if ($fatal || (!$result['retry'] && !$modelSpecific)) {
        break;
    }

    if ($modelIndex + 1 < count($models)) {
        // Next free model, straight away.
        $modelIndex++;
    } elseif (count($models) === 1 && $result['retry'] && !$retriedSame
        && workflow_seconds_left() >= OPENROUTER_RETRY_DELAY_SECONDS + OPENROUTER_MIN_ATTEMPT_SECONDS) {
        // Only one distinct model configured: wait about 2 seconds and retry it once.
        $retriedSame = true;
        $modelIndex = 0;
        usleep(OPENROUTER_RETRY_DELAY_SECONDS * 1000000);
    } else {
        break;
    }

    if (workflow_seconds_left() < OPENROUTER_MIN_ATTEMPT_SECONDS) {
        break;
    }
}

if ($workflow && count($attempts) > 1) {
    error_log('[3d7 workflow] retry used: model=' . $attempts[0][0] . ' status=' . $attempts[0][1]['status']
        . '; served by ' . end($attempts)[0] . ' on attempt ' . count($attempts));
}

if (!$workflow) {
    foreach ($attempts as [$m, $r]) {
        error_log('[3d7 workflow] model=' . $m . ' status=' . $r['status'] . ($r['message'] !== '' ? ' detail=' . $r['message'] : ''));
    }
    $last = end($attempts)[1];
    // Busy: the last model was slow, rate-limited or failed in a way another try may fix, and the
    // chain ran out of models or time.
    $busy = $last['retry'] || in_array($last['status'], ['timeout', 'rate_limited'], true);
    // 503 for busy (rate-limited or slow), so it isn't mistaken for the gateway's own 504.
    http_response_code($busy ? 503 : 502);
    if ($busy) {
        header('Retry-After: 60');
    }
    echo json_encode(['error' => $busy
        ? 'Our AI service is busy right now. Please try again in a minute, or book a call and we will plan it with you.'
        : 'We could not generate your plan just now. Please try again in a minute, or book a call and we will plan it with you.']);
    exit;
}

// Tidy the plan: no cold-outreach email (dropped from the prompt; removed here in case a model
// still adds it), UK spelling, and which route the plan came from so the page and PDF can say
// "from public information" (website) or "from the details you gave" (description).
unset($workflow['email_subject'], $workflow['email_body']);
$workflow = workflow_british_plan($workflow);
// The name the visitor typed wins over the model's guess (page title, PDF and confirmation email).
if ($businessName !== '') {
    $workflow['business_name'] = $businessName;
}
$workflow['source'] = ($websiteContent === '' && $description !== '') ? 'description' : 'website';

// Persist submission (latest 500)
$storageFile = $dataDir . 'workflow-submissions.json';
$stored      = [];
if (file_exists($storageFile)) {
    $stored = json_decode(file_get_contents($storageFile), true) ?: [];
}
array_unshift($stored, [
    'timestamp'    => date('c'),
    'url'          => $url,
    'businessName' => $businessName,
    'businessType' => $businessType,
    'revenueGoal'  => $revenueGoal,
    'result'       => $workflow,
]);
if (count($stored) > 500) $stored = array_slice($stored, 0, 500);
file_put_contents($storageFile, json_encode($stored, JSON_PRETTY_PRINT), LOCK_EX);
@chmod($storageFile, 0640);

echo json_encode($workflow);
