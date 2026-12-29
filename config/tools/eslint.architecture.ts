import type { Linter, Rule } from 'eslint';

// The rules that keep the game layer's modules apart (docs/architecture.md). The DOM ban is not
// here: tsconfig.game.json has no DOM lib, so the compiler enforces it. These rules need no type
// information, so tests/eslint/architecture.ts can run them on files that don't exist.
//
// Known limit: an import is matched by its text, not resolved against the importing file. It only
// matters if a file is named after another layer.

const GAME = 'assets/game';
const TS = '**/*.{ts,mts,cts,tsx}';

// Only the frame driver touches the browser's loop and clock.
const timers = [
    'setTimeout',
    'setInterval',
    'requestAnimationFrame',
    'queueMicrotask',
    'performance',
    'Date',
];
// A reference through the global object is the same call.
const globalObjects = ['window', 'globalThis', 'self'];

const timeMessage =
    'Time goes through the game clock; only the frame driver reads the browser.';

const dynamicImport = {
    selector: 'ImportExpression',
    message: 'Import statically: dynamic imports skip the boundary rules.',
};

// An eager glob is static imports in disguise: one file reads the behaviours folder with it, and
// the pattern there is the only place a boundary rule cannot see.
const glob = {
    selector:
        'CallExpression[callee.type="MemberExpression"][callee.object.type="MetaProperty"][callee.property.name="glob"]',
    message:
        'Only registry/behaviours.ts calls import.meta.glob: its pattern skips the boundary rules.',
};

// `cssText` passes the policy, but wipes what the game has set on the element.
const inlineStyles = [
    'CallExpression[callee.property.name="setAttribute"][arguments.0.value="style"]',
    'MemberExpression[property.name="cssText"]',
    'MemberExpression[property.value="cssText"]',
].map((selector) => ({
    selector,
    message:
        'Set one property (`element.style.top`) or a class: the production policy refuses a style attribute (docs/deploy.md).',
}));

// A game module is imported from another folder: the folder comes right after the `../`.
const gameModule = (names: string[]): string =>
    `^(\\.\\./)+(${names.join('|')})(/|$)|/game/(${names.join('|')})(/|$)`;

// The development panel is loaded by the Stimulus controller behind `import.meta.env.DEV`, so that
// it never reaches the production bundle, and the hologram once the game runs, as the page never
// waits for it: no static import of them, but of their types by the controllers.
const toTheirOwnChunk = {
    regex: '^(\\.{1,2}/)+(director|hologram)(/|$)|/game/(director|hologram)(/|$)',
    message:
        'Only a Stimulus controller loads the director panel, in development builds, and the hologram, after the game: a static import would put it in the bundle of the page or of the game.',
};

// A listener the game attaches is detached with the game: it passes the `signal` of an
// AbortController. Calls are matched by the method's name, on whatever it is called.
const listenerSignal: Rule.RuleModule = {
    meta: {
        type: 'problem',
        schema: [],
        messages: {
            missing:
                'Attach the listener with `{ signal }` from an AbortController, so stopping the game detaches it.',
        },
    },
    create: (context): Rule.RuleListener => ({
        CallExpression(node): void {
            const { callee } = node;
            // `addEventListener(...)` alone is the window's.
            const isListener =
                callee.type === 'Identifier'
                    ? callee.name === 'addEventListener'
                    : callee.type === 'MemberExpression' &&
                      (callee.computed
                          ? callee.property.type === 'Literal' &&
                            callee.property.value === 'addEventListener'
                          : callee.property.type === 'Identifier' &&
                            callee.property.name === 'addEventListener');
            if (!isListener) {
                return;
            }
            const options = node.arguments[2];
            const hasSignal =
                options?.type === 'ObjectExpression' &&
                options.properties.some(
                    (property) =>
                        property.type === 'Property' &&
                        !property.computed &&
                        property.key.type === 'Identifier' &&
                        property.key.name === 'signal',
                );
            if (!hasSignal) {
                context.report({ node, messageId: 'missing' });
            }
        },
    }),
};

interface Restriction {
    patterns?: { regex: string; message: string; allowTypeImports?: true }[];
    // The physics folder itself, which matter-js and its own classes are open to.
    inPhysics?: boolean;
}

const matterJs = {
    regex: '^matter-js(/|$)',
    message: 'The physics engine is reached through the physics module only.',
};

// What the rest of the page may import of the physics. A list of what is open, not of what is
// closed: a new class there is the world's own business until it is added here.
const open = ['world', 'monkey_body', 'bodies', 'kinds', 'motion'].join('|');
const behindTheWorld = {
    regex: `(^\\.{1,2}|/\\.{1,2}|/game)/physics(?!/(${open})$)(/|$)`,
    message:
        'The classes behind PhysicsWorld are its own: ask the world, which also exports their types.',
};

// The Stimulus controllers link the page to the game, and the game to the live board and its server,
// never the reverse.
const toTheController = {
    regex: `^(\\.\\./)+(controllers|board)(/|$)|/game/controllers(/|$)|^@hotwired/stimulus$`,
    message:
        'The game layer knows neither the Stimulus controllers, which call into it, nor the live board and its network.',
};

// no-restricted-imports is one rule per file: each block states everything that applies to it.
const imports = ({
    patterns = [],
    inPhysics = false,
}: Restriction = {}): Linter.RulesRecord => ({
    'no-restricted-imports': [
        'error',
        {
            patterns: inPhysics
                ? patterns
                : [matterJs, behindTheWorld, ...patterns],
        },
    ],
});

export const architecture: Linter.Config[] = [
    {
        name: 'architecture/assets',
        files: [`assets/**/${TS}`],
        rules: {
            ...imports({
                patterns: [{ ...toTheirOwnChunk, allowTypeImports: true }],
            }),
            'no-restricted-syntax': [
                'error',
                {
                    selector:
                        'ImportExpression[source.value=/^matter-js(\\/|$)/]',
                    message: matterJs.message,
                },
                {
                    // `source` escapes the slashes, as a selector needs.
                    selector: `ImportExpression[source.value=/${new RegExp(behindTheWorld.regex).source}/]`,
                    message: behindTheWorld.message,
                },
                ...inlineStyles,
            ],
        },
    },
    {
        name: 'architecture/time',
        files: [`${GAME}/${TS}`],
        ignores: [`${GAME}/frame/${TS}`],
        rules: {
            'no-restricted-globals': [
                'error',
                ...timers.map((name) => ({ name, message: timeMessage })),
            ],
            'no-restricted-properties': [
                'error',
                ...globalObjects.flatMap((object) =>
                    timers.map((property) => ({
                        object,
                        property,
                        message: timeMessage,
                    })),
                ),
            ],
        },
    },
    {
        name: 'architecture/syntax',
        files: [`${GAME}/${TS}`],
        ignores: [`${GAME}/registry/${TS}`],
        rules: {
            'no-restricted-syntax': [
                'error',
                dynamicImport,
                glob,
                ...inlineStyles,
            ],
        },
    },
    {
        name: 'architecture/registry',
        files: [`${GAME}/registry/${TS}`],
        rules: {
            'no-restricted-syntax': ['error', dynamicImport, ...inlineStyles],
        },
    },
    {
        name: 'architecture/game',
        files: [`${GAME}/${TS}`],
        ignores: [`${GAME}/physics/${TS}`, `${GAME}/director/${TS}`],
        rules: imports({ patterns: [toTheController, toTheirOwnChunk] }),
    },
    {
        name: 'architecture/director',
        files: [`${GAME}/director/${TS}`],
        rules: imports({ patterns: [toTheController] }),
    },
    {
        name: 'architecture/listeners',
        files: [`${GAME}/${TS}`],
        plugins: {
            architecture: { rules: { 'listener-signal': listenerSignal } },
        },
        rules: { 'architecture/listener-signal': 'error' },
    },
    {
        name: 'architecture/physics',
        files: [`${GAME}/physics/${TS}`],
        rules: imports({
            patterns: [toTheController, toTheirOwnChunk],
            inPhysics: true,
        }),
    },
    {
        name: 'architecture/leaves',
        files: [`${GAME}/clock/${TS}`, `${GAME}/events/${TS}`],
        rules: imports({
            patterns: [
                {
                    regex: '^\\.\\./|/game/|^@hotwired/stimulus$',
                    message:
                        'The clock and the events bus import no other game module, and not Stimulus.',
                },
            ],
        }),
    },
    {
        name: 'architecture/projection',
        files: [`${GAME}/projection/${TS}`],
        rules: imports({
            patterns: [
                {
                    regex: '^\\.\\./(?!(dice|house(\\.json)?|looks|materials|pen|project|scene|vector|view)$|\\.\\./)|^(\\.\\./){2}(?!sky/schedule$)|/game/|^@hotwired/',
                    message:
                        'The projection turns a scene into light and knows nothing else of the game.',
                },
                {
                    regex: '^\\.{1,2}/house(\\.json)?$',
                    message:
                        'The projection is shared by every scene: it is handed one.',
                },
            ],
        }),
    },
    {
        // The scene itself: the one module that reads its file.
        name: 'architecture/scene',
        files: [`${GAME}/projection/house.ts`],
        rules: imports({ patterns: [toTheController, toTheirOwnChunk] }),
    },
    {
        name: 'architecture/brain',
        files: [`${GAME}/{brain,activities,ports,lines}/${TS}`],
        rules: imports({
            patterns: [
                toTheController,
                toTheirOwnChunk,
                {
                    regex: gameModule([
                        'physics',
                        'look',
                        'motor',
                        'voice',
                        'monkey',
                        'frame',
                    ]),
                    message:
                        'The Brain, the activities and the ports reach the Motor through its port, say lines through the events bus and never touch the frame driver.',
                },
            ],
        }),
    },
];
