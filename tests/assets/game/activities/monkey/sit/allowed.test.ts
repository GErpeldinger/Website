import { describe, expect, it } from 'vitest';
import {
    canSit,
    SEAT,
} from '../../../../../../assets/game/activities/monkey/sit/allowed';
import { HOUSE } from '../../../../../../assets/game/projection/house';
import { placesOf } from '../../../../../../assets/game/projection/places';
import { knowing } from '../acting';
import { piece, type LiveContext } from '../stage';
import { restful } from './restful';

describe('whether he can go and sit', () => {
    it('is that he can when nothing keeps him', () => {
        expect(canSit(knowing(restful))).toBe(true);
    });

    it.each<[string, LiveContext]>([
        ['there is no background', { places: [] }],
        ['it has no seat', { places: ['door'] }],
        ['nobody knows its places', { places: undefined }],
        ['he is there already', { inBackground: true }],
        ['nobody knows whether he is there', { inBackground: undefined }],
        ['the visitor holds him', { free: false }],
        ['nothing weighs anything', { zeroGravity: true }],
        ['his cigarette is gone', { hasCigarette: false }],
        ['motion is reduced', { reducedMotion: true }],
        ['a piece lies about', { loosePieces: [piece(1, 100)] }],
        ['a piece is on its way home', { flyingPieces: [1] }],
    ])('is not when %s', (_when, over) => {
        expect(canSit(knowing({ ...restful, ...over }))).toBe(false);
    });

    it('is about a seat of the scene', () => {
        expect(placesOf(HOUSE)).toContain(SEAT);
    });
});
