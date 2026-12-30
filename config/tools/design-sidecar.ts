import { readFileSync, writeFileSync } from 'node:fs';
import postcss from 'postcss';
import type { AtRule, ChildNode, Container, Declaration, Rule } from 'postcss';
import selectorParser from 'postcss-selector-parser';

// The `css` of each component of .impeccable/design.json (rendered by Impeccable's live panel) is
// generated here from the block files. `node config/tools/design-sidecar.ts` writes it, `--check`
// fails when it is stale (make fmt, make check).

const sidecarPath = '.impeccable/design.json';
const blocksDir = 'assets/styles/blocks';

export interface ComponentConfig {
    // The block file, in assets/styles/blocks/.
    file: string;
    // Shipped class (no dot) to specimen class (no dot), for the ones that are not `ds-` + name.
    classes?: Record<string, string>;
    // Specimen CSS put before the shipped rules: what the page gives for free.
    preamble: string;
    // Shipped selectors whose rules are left out, for markup the specimen doesn't have.
    dropRules?: string[];
    // At-rule preludes (`@media (width > 860px)`) left out whole.
    dropAtRules?: string[];
    // Shipped selector to the properties removed from its top-level rule.
    dropDeclarations?: Record<string, string[]>;
    // Shipped selector to the declarations replaced in its top-level rule, or added at its start.
    setDeclarations?: Record<string, Record<string, string>>;
}

// A specimen is not the page: a shadow DOM gets neither the reset (reset.css) nor the text
// defaults and focus ring of the bare elements (elements.css), so each root repeats them.
const base = (root: string): string =>
    `${root}, ${root} *, ${root} *::before, ${root} *::after { box-sizing: border-box; margin: 0; } ` +
    `${root} { color: var(--fg); font-family: var(--font); font-size: var(--step-0); font-weight: var(--weight-regular); line-height: 1.5; } ` +
    `${root}:focus-visible, ${root} :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`;

// Keyed by the component's name in the sidecar.
export const components: Record<string, ComponentConfig> = {
    'Link Pill': { file: 'pill.css', preamble: base('.ds-pill') },
    Card: {
        file: 'card.css',
        preamble: base('.ds-cards'),
        // The page places them: the specimen sits in the flow.
        dropDeclarations: {
            '.cards': ['position', 'top', 'left', 'translate'],
        },
    },
    'Power Line Figure': {
        file: 'figure.css',
        preamble: base('.ds-figure'),
        // Placed and revealed by the hologram: the specimen sits in the flow, visible.
        dropDeclarations: {
            '.figure': ['position', 'z-index', 'visibility', 'opacity'],
        },
        setDeclarations: { '.figure': { display: 'inline-flex' } },
        dropRules: ['.figure[data-shown]'],
    },
    Dock: {
        file: 'dock.css',
        // The group is the shipped `.dock-tools`; `.dock` places it on the road.
        classes: { 'dock-tools': 'ds-dock' },
        preamble: base('.ds-dock'),
        dropRules: ['.dock', '.dock:not([data-ready])'],
        setDeclarations: { '.dock-tools': { display: 'inline-flex' } },
    },
    'Speech Bubble': {
        file: 'bubble.css',
        preamble: base('.ds-bubble'),
        // Placed and revealed by the voice module: the specimen sits in the flow, visible.
        dropDeclarations: { '.bubble': ['position', 'opacity'] },
        setDeclarations: { '.bubble': { display: 'inline-block' } },
    },
};

// Newlines and their indentation become one space: the output is one line.
const oneLine = (text: string): string => text.replace(/\s*\n\s*/g, ' ').trim();

const isDeclaration = (node: ChildNode): node is Declaration =>
    node.type === 'decl';
const isRule = (node: ChildNode): node is Rule => node.type === 'rule';
const isAtRule = (node: ChildNode): node is AtRule => node.type === 'atrule';

// The block files are plain CSS: nesting and the other at-rules are refused, not guessed at.
function unsupported(what: string, name: string): never {
    throw new Error(
        `${name}: ${what} is not supported by config/tools/design-sidecar.ts.`,
    );
}

// Which configured keys matched something: an unused one is a rename the config missed.
class Usage {
    private readonly used = new Set<string>();
    private readonly name: string;
    private readonly config: ComponentConfig;

    constructor(name: string, config: ComponentConfig) {
        this.name = name;
        this.config = config;
    }

    use(key: string): void {
        this.used.add(key);
    }

    assertAllUsed(): void {
        const keys = [
            ...Object.keys(this.config.classes ?? {}).map(
                (c) => `classes ${c}`,
            ),
            ...(this.config.dropRules ?? []).map((s) => `dropRules ${s}`),
            ...(this.config.dropAtRules ?? []).map((a) => `dropAtRules ${a}`),
            ...Object.entries(this.config.dropDeclarations ?? {}).flatMap(
                ([s, props]) => props.map((p) => `dropDeclarations ${s} ${p}`),
            ),
            ...Object.keys(this.config.setDeclarations ?? {}).map(
                (s) => `setDeclarations ${s}`,
            ),
        ];
        for (const key of keys) {
            if (!this.used.has(key)) {
                throw new Error(
                    `${this.name}: the config key "${key}" matched nothing in ${this.config.file}.`,
                );
            }
        }
    }
}

function rename(
    selector: string,
    config: ComponentConfig,
    usage: Usage,
): string {
    return selectorParser((selectors) => {
        selectors.walkNesting(() => {
            unsupported('a top-level &', config.file);
        });
        selectors.walkClasses((node) => {
            const mapped = config.classes?.[node.value];
            if (mapped !== undefined) {
                usage.use(`classes ${node.value}`);
            }
            const name = mapped ?? `ds-${node.value}`;
            if (
                mapped === undefined &&
                Object.values(config.classes ?? {}).includes(name)
            ) {
                throw new Error(
                    `${config.file}: the class ".${node.value}" would be renamed ".${name}", already the specimen name of another class.`,
                );
            }
            node.value = name;
        });
    }).processSync(selector);
}

function renderRule(
    rule: Rule,
    config: ComponentConfig,
    usage: Usage,
    topLevel: boolean,
): string {
    const shipped = oneLine(rule.selector);
    const dropped = topLevel ? (config.dropDeclarations?.[shipped] ?? []) : [];
    const set = topLevel ? (config.setDeclarations?.[shipped] ?? {}) : {};
    if (topLevel && config.setDeclarations?.[shipped] !== undefined) {
        usage.use(`setDeclarations ${shipped}`);
    }
    const seen = new Set<string>();
    const declarations: [string, string][] = [];
    for (const node of rule.nodes) {
        if (!isDeclaration(node)) {
            return unsupported(`a nested ${node.type}`, rule.selector);
        }
        if (dropped.includes(node.prop)) {
            usage.use(`dropDeclarations ${shipped} ${node.prop}`);
            continue;
        }
        seen.add(node.prop);
        declarations.push([
            node.prop,
            set[node.prop] ??
                `${oneLine(node.value)}${node.important ? ' !important' : ''}`,
        ]);
    }
    const added = Object.entries(set).filter(([prop]) => !seen.has(prop));
    if (declarations.length + added.length === 0) {
        return '';
    }
    return `${rename(shipped, config, usage)} { ${[...added, ...declarations].map(([prop, value]) => `${prop}: ${value};`).join(' ')} }`;
}

function renderNodes(
    parent: Container,
    config: ComponentConfig,
    usage: Usage,
    topLevel: boolean,
): string[] {
    const out: string[] = [];
    for (const node of parent.nodes ?? []) {
        if (isRule(node)) {
            const shipped = oneLine(node.selector);
            if (config.dropRules?.includes(shipped) === true) {
                usage.use(`dropRules ${shipped}`);
            } else if (node.nodes.length > 0) {
                const rule = renderRule(node, config, usage, topLevel);
                if (rule !== '') {
                    out.push(rule);
                }
            }
        } else if (
            isAtRule(node) &&
            node.name === 'media' &&
            node.first !== undefined
        ) {
            const prelude = `@media ${oneLine(node.params)}`;
            if (config.dropAtRules?.includes(prelude) === true) {
                usage.use(`dropAtRules ${prelude}`);
                continue;
            }
            const inner = renderNodes(node, config, usage, false);
            if (inner.length > 0) {
                out.push(`${prelude} { ${inner.join(' ')} }`);
            }
        } else {
            unsupported(`"${node.toString().slice(0, 40)}"`, config.file);
        }
    }
    return out;
}

// The specimen CSS of one block file: comments gone, classes renamed, the layer unwrapped, one line.
export function componentCss(
    source: string,
    config: ComponentConfig,
    name: string = config.file,
): string {
    const root = postcss.parse(source);
    root.walkComments((comment) => {
        comment.remove();
    });
    root.walkAtRules('layer', (layer) => {
        if (layer.nodes !== undefined && layer.nodes.length > 0) {
            layer.replaceWith(layer.nodes);
        }
    });
    const usage = new Usage(name, config);
    const shipped = renderNodes(root, config, usage, true);
    usage.assertAllUsed();
    return [config.preamble, ...shipped]
        .filter((rule) => rule !== '')
        .join(' ');
}

interface Sidecar {
    components: { name: string; css: string }[];
}

type Read = (file: string) => string;

// The sidecar with every configured component's css regenerated, and what changed.
export function regenerate<T extends Sidecar>(
    sidecar: T,
    read: Read,
): { sidecar: T; drifted: string[] } {
    const drifted: string[] = [];
    const updated = sidecar.components.map((component) => {
        const config = components[component.name];
        if (config === undefined) {
            throw new Error(
                `No block file is configured for the component "${component.name}" in config/tools/design-sidecar.ts.`,
            );
        }
        const css = componentCss(
            read(`${blocksDir}/${config.file}`),
            config,
            component.name,
        );
        if (css !== component.css) {
            drifted.push(component.name);
        }
        return { ...component, css };
    });
    const missing = Object.keys(components).filter(
        (name) => !sidecar.components.some((c) => c.name === name),
    );
    if (missing.length > 0) {
        throw new Error(
            `The sidecar has no component named ${missing.map((name) => `"${name}"`).join(', ')}, configured in config/tools/design-sidecar.ts.`,
        );
    }
    return { sidecar: { ...sidecar, components: updated }, drifted };
}

if (import.meta.main) {
    const check = process.argv.includes('--check');
    const sidecar = JSON.parse(readFileSync(sidecarPath, 'utf8')) as Sidecar;
    const result = regenerate(sidecar, (file) => readFileSync(file, 'utf8'));
    if (check && result.drifted.length > 0) {
        console.error(
            `${sidecarPath}: the css of ${result.drifted.join(', ')} is out of date with ${blocksDir}/. Run \`make fmt\`.`,
        );
        process.exitCode = 1;
    } else if (!check) {
        writeFileSync(
            sidecarPath,
            `${JSON.stringify(result.sidecar, null, 4)}\n`,
        );
    }
}
