<?php

declare(strict_types=1);

use Symfony\Component\Filesystem\Filesystem;
use TwigCsFixer\Config\Config;
use TwigCsFixer\Environment\StubbedEnvironment;
use TwigCsFixer\Report\Violation;
use TwigCsFixer\Runner\Linter;
use TwigCsFixer\Token\Tokenizer;

/**
 * With the project's own config: twig-cs-fixer leaves out, without a word, a rule it may not run.
 *
 * @return list<string> the line and the message of each text the rule refuses in this template
 */
function untranslated(string $template): array
{
    $file = (string) tempnam(sys_get_temp_dir(), 'twig');
    $files = new Filesystem();
    $files->dumpFile($file, $template);
    $environment = new StubbedEnvironment();
    $config = require __DIR__ . '/../config/tools/twig-cs-fixer.php';
    assert($config instanceof Config);
    $rules = $config->getRuleset()->allowNonFixableRules($config->areNonFixableRulesAllowed());
    $report = new Linter($environment, new Tokenizer($environment))->run([new SplFileInfo($file)], $rules);
    $files->remove($file);

    return array_values(array_map(
        static fn (Violation $fault): string => (int) $fault->getLine() . ": {$fault->getMessage()}",
        array_filter(
            $report->getViolations(),
            static fn (Violation $fault): bool => $fault->getRuleName() === UntranslatedTextRule::class,
        ),
    ));
}

it('refuses a text written in a template', function (string $template, string $fault): void {
    expect(untranslated($template))->toBe(["{$fault}\" is not translated: put it in translations/."]);
})->with([
    'an element' => ['<p class="a">Hello</p>', '1: "Hello'],
    'no element' => ['Hello', '1: "Hello'],
    'an accent' => ["<p>\n    À {{ time }}\n</p>", '2: "À'],
    'an entity' => ['<p>&eacute;</p>', '1: "&eacute;'],
    'around a value' => ['<p>{{ total }} bombs</p>', '1: "bombs'],
    'a branch' => ["{% if a %}\n<b>{{ 'key'|trans }}</b>\n{% else %}\nNone\n{% endif %}", '4: "None'],
    'after an address with a value' => ['<a href="{{ path(\'home\') }}">Home</a>', '1: "Home'],
    'after an arrow in an attribute' => ['<p data-action="a->b">Hello</p>', '1: "Hello'],
    'a picture' => ['<img src="a.png" alt="A monkey">', '1: "A monkey'],
    'a label' => ["<nav\n    aria-label=\"{{ count }} links\"></nav>", '2: "links'],
    'more than a name' => ['<p>GitHub profile</p>', '1: "GitHub profile'],
]);

it('accepts the rest', function (string $template): void {
    expect(untranslated($template))->toBe([]);
})->with([
    'a translation' => ["<p title=\"{{ 'a.b'|trans }}\">{{ 'a.b'|trans }}</p>"],
    'marks and numbers' => ["<title>{{ 'a'|trans }} – {{ 'b'|trans }}</title>, 404&nbsp;%."],
    'names' => ['<a>LinkedIn</a>, <a title="GitHub">GitHub</a>.'],
    'what no one reads' => ['<!DOCTYPE html><p class="a" aria-labelledby="b" data-title="c">{# Note #}</p><img alt="">'],
    'a line that says so' => ["{# twig-cs-fixer-disable-next-line UntranslatedText #}\n<b aria-hidden=\"true\">Zzz</b>"],
]);
