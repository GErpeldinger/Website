#!/bin/sh
set -e

if [ "$1" = 'frankenphp' ] || [ "$1" = 'php' ] || [ "$1" = 'bin/console' ]; then

	if [ -z "$(ls -A 'vendor/' 2>/dev/null)" ]; then
		composer install --prefer-dist --no-progress --no-interaction
	fi

	# Display information about the current project
	# Or about an error in project initialization
	php bin/console -V

	# The database. The production image has the folder already, under its volume.
	mkdir -p var/data

	# Before the server only, not a console command. All the pending migrations run, or none. When they
	# fail, the site still serves what it can, and the healthcheck, which looks for this file, fails.
	if [ "$1" = 'frankenphp' ]; then
		rm -f /tmp/migrations-failed
		# Kept in the file, and set here: no other process has it, and migrations run in a transaction.
		# Only speed, so a failure is told and the site starts in the old mode.
		php bin/console dbal:run-sql --force-fetch 'PRAGMA journal_mode=WAL' | grep -qw wal \
			|| echo 'Warning: the database is not in WAL mode, additions wait for the disk longer.' >&2
		php bin/console doctrine:migrations:migrate --no-interaction || touch /tmp/migrations-failed
	fi

	echo 'PHP app ready!'
fi

exec docker-php-entrypoint "$@"
