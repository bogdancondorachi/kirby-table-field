<?php

$port = getenv('FIXTURE_PORT');
$token = getenv('FIXTURE_TOKEN');
$root = getenv('FIXTURE_ROOT');

if (
  PHP_SAPI !== 'cli-server' ||
  !is_string($port) || !ctype_digit($port) ||
  !is_string($token) || preg_match('/\A[a-f0-9]{64}\z/', $token) !== 1 ||
  !is_string($root) || $root !== $_SERVER['DOCUMENT_ROOT'] ||
  ($_SERVER['REMOTE_ADDR'] ?? '') !== '127.0.0.1' ||
  ($_SERVER['HTTP_HOST'] ?? '') !== '127.0.0.1:' . $port
) {
  http_response_code(403);
  exit;
}

if (!hash_equals($token, $_SERVER['HTTP_X_FIXTURE_TOKEN'] ?? '')) {
  http_response_code(403);
  exit;
}

if ($_SERVER['REQUEST_URI'] === '/__fixture_ready') {
  header('X-Fixture-Ready: ' . $token);
  http_response_code(204);
  exit;
}

$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$path = realpath($root . '/' . ltrim(urldecode($uri), '/'));
$media = realpath($root . '/media');
if ($path !== false && $media !== false && is_file($path) && str_starts_with($path, $media . DIRECTORY_SEPARATOR)) {
  return false;
}

(static function () {
  require __DIR__ . '/../../vendor/autoload.php';
  require __DIR__ . '/../../index.php';
})();

$_SERVER['SCRIPT_NAME'] = '/index.php';

$kirby = new Kirby\Cms\App([
  'roots' => ['index' => $root],
  'options' => ['api.allowImpersonation' => true],
  'user' => 'kirby',
  'users' => [[
    'id' => 'browser-fixture',
    'email' => 'fixture@example.invalid',
    'role' => 'admin'
  ]]
]);

echo $kirby->render();
