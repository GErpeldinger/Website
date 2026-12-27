#!/bin/sh
# The contact form of a running production image (make prod-test).
# Usage: contact-test.sh SITE CASE COMPOSE, COMPOSE being the command of the stack.
# The case says which settings the caller gave the site: closed (none) or open (the stack's mailer).
set -eu

site=$1
compose=$3
answer=$(mktemp)
drip=
trap 'rm -f "$answer"; [ -z "$drip" ] || docker rm --force "$drip" >/dev/null' EXIT

# What nothing but the mail may hold.
visitor=visitor-4d1f@example.org
text='Une ligne à lire 7c2e.'
subject=

fail() {
	echo "contact form: $*" >&2
	exit 1
}

get() { # get PATH [curl option...]: the headers and the body, without carriage returns
	path=$1
	shift
	curl --insecure --silent --show-error --max-time 30 --include "$@" "$site$path" | tr -d '\r' > "$answer"
}

status() { sed -n '1s/^[^ ]* \([0-9]*\).*/\1/p' "$answer"; }

expects() { # expects STATUS TEXT: of the last answer
	[ "$(status)" = "$1" ] || fail "HTTP $(status), not $1"
	grep -qF -- "$2" "$answer" || fail "the answer $1 does not say: $2"
}

send() { # send [curl option...]: opens the form, waits as a person would, and sends it as a browser does
	get /fr/contact
	opened=$(sed -n 's/.*name="contact\[opened\]" value="\([^"]*\)".*/\1/p' "$answer")
	[ -n "$opened" ] || fail 'the form carries no time'
	sleep 4
	get /fr/contact --header "Origin: $site" --data-urlencode "contact[opened]=$opened" --data-urlencode 'contact[_token]=csrf-token' \
		--data-urlencode "contact[email]=$visitor" --data-urlencode 'contact[name]=Ada' --data-urlencode "contact[subject]=${subject:-Sujet 9b3d}" --data-urlencode 'contact[empty]=' "$@"
}

fails_in_time() { # fails_in_time KIND: the page says so within its 10 s, whatever the mail server does
	started=$(date +%s)
	send --data-urlencode "contact[message]=$text"
	took=$(($(date +%s) - started - 4))
	expects 502 'peut-être pas parti'
	[ "$took" -le 12 ] || fail "a $1 mail server holds the page for $took s"
}

received() { # the text of every mail the catcher holds, whole
	$compose exec -T php php -r '
		$api = "http://mailer:8025/";
		foreach (json_decode(file_get_contents($api . "api/v1/messages"))->messages as $mail) {
			echo file_get_contents($api . "api/v1/message/{$mail->ID}/raw"), "\n";
		}'
}

case $2 in
closed)
	get /fr/contact
	expects 503 'Le site ne peut pas envoyer de message'
	! grep -q '<form' "$answer" || fail 'the page has a form, and the site can not send'
	get /en/contact --data-urlencode "contact[message]=$text"
	expects 503 'The site can’t send messages for now'
	;;
open)
	# As long as a message can be: 5,000 characters, each sent as twelve.
	long=$(printf '😀%.0s' $(seq 5000))
	subject=$(printf '😀%.0s' $(seq 150))
	send --data-urlencode "contact[message]=$long"
	subject=
	expects 303 'location: /fr/contact/sent'
	! grep -iq '^set-cookie:' "$answer" || fail 'it leaves a cookie'
	send --data-urlencode "contact[message]=$text"
	expects 303 'location: /fr/contact/sent'
	mails=$(received | tr -d '\r')
	for header in 'From: site@example.com' 'To: owner@example.com' 'Subject: [Site] Sujet 9b3d' "Reply-To: Ada <$visitor>" 'Content-Type: text/plain; charset=utf-8'; do
		echo "$mails" | tr -d '"' | grep -qxF "$header" || fail "no mail has the header $header: $mails"
	done
	echo "$mails" | grep -q '7c2e\.' || fail 'the message did not arrive'

	get /fr/contact --data-binary "contact[message]=$(head -c 80000 /dev/zero | tr '\0' a)"
	[ "$(status)" = 413 ] || fail "a body of 80 KB is read: HTTP $(status)"

	send --data-urlencode "contact[message]=$text" --data-urlencode 'contact[empty]=https://example.org'
	expects 422 'un champ caché était rempli'
	[ "$(received | grep -c '^Subject:')" = 2 ] || fail 'a message left with the hidden field filled'

	# A mail server that takes the connection and never says a word.
	$compose pause mailer
	fails_in_time silent
	$compose unpause mailer
	grep -qF "$text" "$answer" || fail 'the page lost what was typed'
	grep -qF 'value="Sujet 9b3d"' "$answer" || fail 'the page lost the subject'
	grep -qF "value=\"$visitor\"" "$answer" || fail 'the page lost the address'

	# One that answers, every 4 s: PHP would kill the page at 30 s, and the text with it.
	$compose stop mailer
	php=$($compose ps --quiet php)
	drip=$(docker run --detach --network "$(docker inspect --format '{{range $name, $_ := .NetworkSettings.Networks}}{{$name}}{{end}}' "$php")" \
		--network-alias mailer --volume "$PWD/tests/Fixtures/smtp.php:/smtp.php:ro" --entrypoint php \
		"$(docker inspect --format '{{.Image}}' "$php")" /smtp.php 0.0.0.0:1025 4)
	fails_in_time slow
	# It says what it heard once it is done.
	docker wait "$drip" >/dev/null
	docker logs "$drip" | grep -q '^MAIL FROM' || fail 'the slow mail server was not spoken to'
	docker rm --force "$drip" >/dev/null
	drip=

	send --data-urlencode "contact[message]=$text"
	expects 502 'peut-être pas parti'

	# A name lookup that hangs for 25 s: curl must not wait for it past the 10 s.
	started=$(date +%s)
	said=$(docker run --rm --dns 192.0.2.1 --dns-option timeout:25 --dns-option attempts:1 \
		--env APP_SECRET=local-prod-test --env MAILER_DSN=smtp://mail.example.com --entrypoint php \
		"$(docker inspect --format '{{.Image}}' "$php")" bin/console mailer:test --from=site@example.com owner@example.com 2>&1) &&
		fail 'a mail left without a name lookup'
	took=$(($(date +%s) - started))
	echo "$said" | grep -q 'Resolving timed out' || fail "the name lookup did not hang: $said"
	[ "$took" -le 15 ] || fail "a name lookup that hangs holds the mail for $took s"

	logs=$($compose logs php 2>&1)
	echo "$logs" | grep -q 'A contact message was not sent' || fail 'the log does not say that a message did not leave'
	echo "$logs" | grep -q '"uri":"/fr/contact"' || fail 'no access log line to compare with: the next check proves nothing'
	for typed in "$visitor" 7c2e 9b3d owner@example.com site@example.com; do
		! echo "$logs" | grep -F "$typed" || fail "the log holds $typed"
	done
	;;
*) fail "unknown case $2" ;;
esac
echo "contact form right when the site is $2"
