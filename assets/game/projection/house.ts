import house from './house.json';
import type { Scene } from './scene';

// The type can't be read from the file: house.test.ts checks it.
export const HOUSE = house as unknown as Scene;
