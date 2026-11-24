<?php
error_reporting(0);
ini_set('display_errors', '0');
ini_set('log_errors', '1');

require_once __DIR__ . '/../lib/bootstrap.php';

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
    for ($hop = 0; $hop <= 3; $hop++) {
        $target = workflow_safe_target($url);
        if (!$target) {
            return '';
        }
        [$host, $port, $ip] = $target;
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL            => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 12,
            CURLOPT_CONNECTTIMEOUT => 5,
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
You are a senior revenue operations consultant. Analyse the business below and design their optimal revenue workflow to achieve the goal: {$goalText}.

BUSINESS CONTEXT:
{$context}

Return ONLY a valid JSON object — no surrounding text, no markdown fences. Use exactly this structure:
{
  "business_name": "inferred or provided business name",
  "current_workflow_summary": "one paragraph describing the apparent current lead-to-cash flow based on the website or description",
  "recommended_workflow_summary": "one paragraph describing the improved revenue workflow you recommend",
  "mermaid_code": "complete Mermaid flowchart using flowchart TD syntax with 6-10 nodes and alphanumeric-only node IDs",
  "revenue_levers": ["lever 1", "lever 2", "lever 3", "lever 4"],
  "implementation_notes": "2-3 sentences on the highest-priority first steps to implement this workflow",
  "email_subject": "cold outreach subject line referencing their specific workflow gap",
  "email_body": "150-word personalised cold outreach email offering the workflow audit as value, written as a revenue consultant"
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

Rules: mermaid_code must use only alphanumeric node IDs; node labels must contain NO parentheses — write "SQL Handoff" not "SQL (Handoff)"; keep the diagram to 6-8 nodes maximum; revenue_levers must be an array of 3-5 strings; output nothing outside the JSON object.
PROMPT;

$apiKey = defined('OPENROUTER_API_KEY') ? OPENROUTER_API_KEY : api_env('OPENROUTER_API_KEY');
if (!$apiKey) {
    http_response_code(500);
    echo json_encode(['error' => 'AI service not configured (missing OPENROUTER_API_KEY)']);
    exit;
}

// Model is one server setting: SetEnv OPENROUTER_MODEL in public_html/api/.htaccess.
// The default is a free model. openai/gpt-oss-120b:free was withdrawn by OpenRouter in Nov 2026.
const OPENROUTER_DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl:free';
$model = api_env('OPENROUTER_MODEL') ?: OPENROUTER_DEFAULT_MODEL;
// Spend guard: paid models need Richard's approval, recorded as SetEnv OPENROUTER_ALLOW_PAID 1.
if (substr($model, -5) !== ':free' && api_env('OPENROUTER_ALLOW_PAID') !== '1') {
    error_log('[3d7 workflow] OPENROUTER_MODEL "' . $model . '" is not a :free model and OPENROUTER_ALLOW_PAID is not 1; using the default');
    $model = OPENROUTER_DEFAULT_MODEL;
}

$openRouterPayload = json_encode([
    'model'           => $model,
    'messages'        => [['role' => 'user', 'content' => $prompt]],
    'max_tokens'      => 4096,
    // Ask for a JSON object. Models that don't support it ignore the parameter, and the
    // parsing below still strips fences and extracts the outermost object.
    'response_format' => ['type' => 'json_object'],
]);

$ch = curl_init();
curl_setopt_array($ch, [
    CURLOPT_URL            => 'https://openrouter.ai/api/v1/chat/completions',
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $openRouterPayload,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT        => 120,
    CURLOPT_HTTPHEADER     => [
        'Content-Type: application/json',
        'Authorization: Bearer ' . $apiKey,
        'HTTP-Referer: https://3d7tech.com',
        'X-Title: 3D7 Tech Revenue Workflow Generator',
    ],
]);
$apiResponse = curl_exec($ch);
$curlErr     = curl_error($ch);
curl_close($ch);

if ($curlErr || !$apiResponse) {
    http_response_code(502);
    echo json_encode(['error' => 'AI service unavailable. Please try again shortly.']);
    exit;
}

$apiData = json_decode($apiResponse, true);
if (!$apiData || !isset($apiData['choices'][0]['message']['content'])) {
    http_response_code(502);
    $apiError = $apiData['error']['message'] ?? $apiData['error'] ?? 'Unknown error';
    if (!is_string($apiError)) {
        $apiError = 'Unknown error';
    }
    error_log('[3d7 workflow] OpenRouter error for model ' . $model . ': ' . substr((string) $apiResponse, 0, 500));
    echo json_encode(['error' => 'AI service error: ' . $apiError]);
    exit;
}

$rawResponse = $apiData['choices'][0]['message']['content'];

// Strip markdown code fences (reasoning models sometimes wrap output)
$cleaned = preg_replace('/^```(?:json)?\s*/m', '', $rawResponse);
$cleaned = preg_replace('/^```\s*$/m', '', $cleaned);
$cleaned = trim($cleaned);

$workflow = json_decode($cleaned, true);

// Fallback: extract outermost JSON object if model added surrounding prose
if (!$workflow) {
    if (preg_match('/\{[\s\S]*\}/m', $cleaned, $m)) {
        $workflow = json_decode($m[0], true);
    }
}

if (!$workflow) {
    http_response_code(422);
    echo json_encode(['error' => 'Could not parse workflow output. Please try again.']);
    exit;
}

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
