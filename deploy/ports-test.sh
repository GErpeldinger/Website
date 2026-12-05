#!/bin/sh
# Fails unless production publishes exactly the site's ports, on every IPv4 address: on the VPS a
# port without host_ip stays on loopback. Reads `docker compose config --format json` on stdin.
set -eu

expected='php 0.0.0.0 443:443/tcp
php 0.0.0.0 443:443/udp
php 0.0.0.0 80:80/tcp'

actual=$(php -r '
$config = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
$lines = [];
foreach ($config["services"] as $service => $definition) {
    foreach ($definition["ports"] ?? [] as $port) {
        $lines[] = sprintf("%s %s %s:%s/%s", $service, $port["host_ip"] ?? "(default)",
            $port["published"] ?? "(any)", $port["target"], $port["protocol"] ?? "tcp");
    }
}
sort($lines);
echo implode("\n", $lines);
')

if [ "$actual" = "$expected" ]; then
	echo "ok   production publishes 80/tcp, 443/tcp and 443/udp, on every IPv4 address"
else
	printf 'FAIL production publishes other ports\nexpected:\n%s\nactual:\n%s\n' "$expected" "$actual"
	exit 1
fi
