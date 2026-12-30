import house from './house.json';
import type { Scene } from './scene';
import { ROAD } from './stature';

// The type can't be read from the file: house.test.ts checks it.
export const HOUSE = { ...house, road: ROAD } as unknown as Scene;
