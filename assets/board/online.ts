// How many visitors are online, in what came from the server: null when it doesn't know, undefined
// when this says nothing of it. Not a total: it goes down, so the last one said is the right one.
export const onlineIn = (received: unknown): number | null | undefined => {
    if (
        typeof received !== 'object' ||
        received === null ||
        !('online' in received)
    ) {
        return undefined;
    }
    const { online } = received;
    // The visitor who reads it is there, though the server may have counted just before he came.
    return typeof online === 'number' ? Math.max(1, online) : null;
};
