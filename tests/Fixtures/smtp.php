<?php

declare(strict_types=1);

/*
 * A mail server for one message: php smtp.php ADDRESS DELAY [CODE COMMAND]. It says the port it got,
 * then, at the end, all it heard. DELAY is the seconds before each answer. A COMMAND gets CODE for an answer, or
 * none when it is 0.
 */

/** @var list<string> $argv */
[, $address, $delay] = $argv;
$code = $argv[3] ?? '';
$odd = $argv[4] ?? null;

$server = stream_socket_server("tcp://{$address}");
assert($server !== false);

echo strrchr((string) stream_socket_get_name($server, false), ':'), "\n";
$client = stream_socket_accept($server, 60);
assert($client !== false);

$answer = static function (string $command, string $text) use ($client, $delay, $code, $odd): void {
    usleep((int) ((float) $delay * 1000000));
    if ($command !== $odd) {
        @fwrite($client, "{$text}\r\n");
    } elseif ($code !== '0') {
        @fwrite($client, "{$code} No for visitor@example.org\r\n");
    }
};

$answer('', '220 test');
$heard = '';
$inMessage = false;
while (($line = fgets($client)) !== false) {
    $heard .= $line;
    $command = strtoupper(substr(rtrim($line), 0, 4));
    if ($inMessage) {
        $inMessage = $line !== ".\r\n";
        if (! $inMessage) {
            $answer('.', '250 Taken');
        }

        continue;
    }

    if ($command === 'AUTH') {
        fwrite($client, "334 \r\n");
        $heard .= base64_decode((string) fgets($client), true) . "\n";
    }

    $inMessage = $command === 'DATA';
    $answer($command, match ($command) {
        'EHLO' => "250-test\r\n250 AUTH PLAIN",
        'AUTH' => '235 Welcome',
        'DATA' => '354 Go on',
        'QUIT' => '221 Bye',
        default => '250 Fine',
    });
    if ($command === 'QUIT') {
        break;
    }
}

echo $heard;
