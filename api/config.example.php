<?php
// Copy this file to config.php and fill in real values.
// config.php is gitignored — never commit it.
define('OPENROUTER_API_KEY', 'sk-or-YOUR-KEY-HERE');
// Cloudflare Turnstile secret for the lead forms (api/lib/guard.php). A SetEnv TURNSTILE_SECRET_KEY
// line in public_html/api/.htaccess is read first. While neither is set, the token check is skipped.
define('TURNSTILE_SECRET_KEY', 'YOUR-TURNSTILE-SECRET-HERE');
