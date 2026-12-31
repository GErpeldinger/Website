import type { GameTier } from './tier';

// The version of the page its address asks for (`?version=light` or `?version=full`), whatever the device is
// worth. In the address, it holds for this visit and nothing is stored in the browser.
export const askedIn = (search: string): GameTier | undefined => {
    const asked = /[?&]version=(full|light)(?![^&])/.exec(search)?.[1];
    if (asked === undefined) {
        return undefined;
    }
    return asked === 'full' ? 'full' : 'lite';
};
