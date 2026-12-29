<?php

declare(strict_types=1);

use TwigCsFixer\Config\Config;
use TwigCsFixer\File\Finder;

require_once __DIR__ . '/UntranslatedTextRule.php';

$finder = new Finder();
$finder->in(__DIR__ . '/../../templates');

// No cache file: it would land in the repository root, and linting a few templates is instant.
$config = new Config()
    // A text can't be translated by a tool, and such a rule is left out unless allowed.
    ->allowNonFixableRules()
    ->setFinder($finder)
    ->setCacheFile(null);
$config->getRuleset()->addRule(new UntranslatedTextRule());

return $config;
