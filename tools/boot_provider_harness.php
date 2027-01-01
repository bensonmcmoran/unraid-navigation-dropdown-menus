<?php
// Evaluates the Main-provider code of a .page file against synthetic $disks.
// usage: php boot_provider_harness.php <page> <scenario.json> <workdir>
// Synthetic only: no Unraid runtime. Optional pool_name() stub mirrors the plugin's own fallback.
$page = $argv[1]; $sc = json_decode(file_get_contents($argv[2]), true); $work = $argv[3];
$warn = [];
set_error_handler(function ($n, $s) use (&$warn) { $warn[] = $s; return true; });
$src = str_replace("\r", '', file_get_contents($page));
$body = explode("---\n", $src, 2)[1];
$body = preg_replace('/^<\?php\n/', '', $body, 1);
$body = explode("\n?>\n", $body, 2)[0];
if (($sc['pool_name'] ?? 'none') === 'stub') { function pool_name($n) { return preg_replace('/\d+$/', '', $n); } }
// Marks every translated string. Needs "php -d disable_functions=_" where gettext is loaded.
if (!empty($sc['translate'])) {
    if (function_exists('_')) { fwrite(STDERR, "_() is not replaceable\n"); exit(2); }
    function _($s) { return 'T:' . $s; }
}
// Scenario-level mount state is injected; the real check is unit-tested in boot_fixtures.py.
$GLOBALS['jnd_fx_mounted'] = $sc['mounted'] ?? [];
if (isset($sc['mounted'])) { function jnd_data_mount_available($p, $root = '/mnt') { return in_array(rtrim(trim((string)$p), '/'), $GLOBALS['jnd_fx_mounted'], true); } }
$var = ['version' => '7.3.4']; $display = []; $shares = []; $users = [];
$docroot = $work . '/docroot'; $disks = $sc['disks'];
eval($body);
echo json_encode(['main' => $jndBootstrap['providers']['Main'], 'warnings' => $warn], JSON_UNESCAPED_SLASHES);
