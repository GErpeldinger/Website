import repertoire from './repertoire.json';
import type { ShowNumber, Steps } from './show_number';
import { gone } from './state';
import { sweep } from './sweep';

// Light pieces that lie on the floor, booted home one after the other as he runs past.
export const kickRun: ShowNumber = (pieces, context) => {
    const swept =
        context.zeroGravity === true
            ? undefined
            : sweep(
                  pieces.filter(({ light, onFloor }) => light && onFloor),
                  context,
                  repertoire.kick,
              );
    return (
        swept && {
            ...swept,
            *run(act): Steps<number> {
                const ids = swept.pieces.map(({ id }) => id);
                yield {
                    type: 'kick',
                    pieces: ids,
                    path: 'arc',
                    pace: 'run',
                };
                return gone(ids, act.context());
            },
        }
    );
};
