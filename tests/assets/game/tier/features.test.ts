import { describe, expect, it } from 'vitest';
import {
    browserHas,
    featuresPresent,
    REQUIRED_FEATURES,
} from '../../../../assets/game/tier/features';

describe('featuresPresent', () => {
    it('passes when the browser has every required feature', () => {
        expect(featuresPresent(() => true)).toBe(true);
    });

    it.each(REQUIRED_FEATURES)('fails when %s is missing', (missing) => {
        expect(featuresPresent((name) => name !== missing)).toBe(false);
    });

    it('asks for each feature by name', () => {
        const asked: string[] = [];
        featuresPresent((name) => {
            asked.push(name);
            return true;
        });

        expect(asked).toStrictEqual([...REQUIRED_FEATURES]);
    });
});

describe('browserHas', () => {
    it('reads the global object', () => {
        expect(browserHas('structuredClone')).toBe(true);
        expect(browserHas('noSuchFeatureInAnyBrowser')).toBe(false);
    });
});
