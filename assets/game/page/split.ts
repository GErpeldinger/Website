// Where the page has room for as many pieces as letters: as in styles/exceptions.css.
const isRoomy = (): boolean =>
    window.matchMedia('(width > 860px) and (height > 500px)').matches;

// A marked word (`data-split`, the kind it is when whole) is one piece on a small page, and one a letter on
// another. Said again before each measure, as the page may have changed size.
export const splitWords = (root: ParentNode, apart = isRoomy()): void => {
    for (const word of root.querySelectorAll<HTMLElement>('[data-split]')) {
        for (const letter of word.querySelectorAll('span')) {
            if (apart) {
                letter.dataset.physics = 'letter';
            } else {
                delete letter.dataset.physics;
            }
        }
        if (apart) {
            delete word.dataset.physics;
        } else {
            word.dataset.physics = word.dataset.split;
        }
    }
};
