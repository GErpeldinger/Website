import { relative } from 'node:path';
import type { TestSpecification } from 'vitest/node';
import { BaseSequencer } from 'vitest/node';

// Stryker stops at the first test that fails: the mirrored test of the mutated source comes first,
// then those of its folder, then the others, the shortest first. Isolated files give the same
// verdict in any order.
export function nearestFirst<T extends { moduleId: string }>(
    files: readonly T[],
    source: string,
): T[] {
    const mirror = `tests/${source.replace(/\.ts$/, '.test.ts')}`;
    const folder = mirror.slice(0, mirror.lastIndexOf('/') + 1);
    const distance = ({ moduleId }: T): number => {
        if (moduleId.endsWith(`/${mirror}`)) {
            return 0;
        }
        return moduleId.includes(`/${folder}`) ? 1 : 2;
    };
    // Vitest puts the longest first, to share them among workers: a mutant has a single one.
    return files.toReversed().sort((a, b) => distance(a) - distance(b));
}

// The one source a run is about, from the root. Stryker's Vitest runner sets `related` to the
// mutated file. Without it, as in a plain run, or with several, the order is Vitest's.
export function onlySource({
    root,
    related,
}: {
    root: string;
    related?: string[] | undefined;
}): string | undefined {
    const [source, ...others] = related ?? [];
    return source === undefined || others.length > 0
        ? undefined
        : relative(root, source);
}

export class NearestFirst extends BaseSequencer {
    override async sort(
        files: TestSpecification[],
    ): Promise<TestSpecification[]> {
        const sorted = await super.sort(files);
        const source = onlySource(this.ctx.config);
        return source === undefined ? sorted : nearestFirst(sorted, source);
    }
}
