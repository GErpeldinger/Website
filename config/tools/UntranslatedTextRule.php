<?php

declare(strict_types=1);

use TwigCsFixer\Rules\AbstractRule;
use TwigCsFixer\Token\Token;
use TwigCsFixer\Token\Tokens;

/**
 * Every text a visitor reads or hears comes from translations/. Another way out than NAMES, for a
 * decoration: {# twig-cs-fixer-disable-next-line UntranslatedText #}
 */
final class UntranslatedTextRule extends AbstractRule
{
    private const array NAMES = ['LinkedIn', 'GitHub'];

    // A quoted value may hold a ">", as the arrows of data-action do.
    private const string TAG = '/<(?:[^>"\']|"[^"]*"|\'[^\']*\')*>/';

    private const string SPOKEN = '/\s(?:alt|title|placeholder|aria-(?:label|description|roledescription|valuetext))="\s*\K[^"]+/';

    private const array TEXT = [Token::TEXT_TYPE, Token::WHITESPACE_TYPE, Token::TAB_TYPE, Token::EOL_TYPE];

    protected function process(int $tokenIndex, Tokens $tokens): void
    {
        // A tag may spread over many tokens, with Twig between them: the file is read once, as a whole.
        if ($tokenIndex !== 0) {
            return;
        }

        $html = '';
        $tokenAt = [];
        foreach ($tokens->toArray() as $token) {
            if ($token->isMatching(self::TEXT)) {
                $tokenAt[strlen($html)] = $token;
                $html .= $token->getValue();
            }
        }

        foreach ($this->texts($html) as [$text, $start]) {
            while (! isset($tokenAt[$start])) {
                --$start;
            }

            $this->addError(sprintf('"%s" is not translated: put it in translations/.', trim($text)), $tokenAt[$start]);
        }
    }

    /**
     * @return list<array{string, int}> each text with a letter, between the tags or in an attribute, and where it starts
     */
    private function texts(string $html): array
    {
        // Lines of the same length in place of the tags keep each text where it was, and alone.
        $outside = (string) preg_replace_callback(self::TAG, static fn (array $tag): string => str_repeat("\n", strlen($tag[0])), $html);
        preg_match_all('/\S[^\n]*/', $outside, $between, PREG_OFFSET_CAPTURE);
        preg_match_all(self::SPOKEN, $html, $spoken, PREG_OFFSET_CAPTURE);

        return array_values(array_filter(
            [...$between[0], ...$spoken[0]],
            static fn (array $found): bool => preg_match('/\p{L}/u', html_entity_decode(str_replace(self::NAMES, '', $found[0]))) === 1,
        ));
    }
}
