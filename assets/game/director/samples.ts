// Stryker disable all: development fixtures, checked by the compiler against the payloads.
import type { GameEvents } from '../events/game_events';
import type { MonkeyRequest, MonkeyRequestType } from '../ports/monkey';
import type { MotorRequest } from '../ports/motor';

// A payload for each event, to start the director panel's form from. Typed against the event
// list, so a new event cannot be added without one.
export const eventSamples: { [Name in keyof GameEvents]: GameEvents[Name] } = {
    'item.freed': { id: 0, kind: 'block', by: 'impact' },
    'item.grabbed': {
        id: 0,
        kind: 'block',
        at: { x: 500, y: 300 },
        ofName: false,
    },
    'item.caught': { id: 0, kind: 'letter' },
    'item.dropped': { id: 0, kind: 'block' },
    'item.thrown': { id: 0, kind: 'block', speed: 12 },
    'item.bumped': { id: 0, kind: 'block', velocity: { x: 0, y: 9 } },
    'item.hit': { id: 0, kind: 'block', speed: 9, against: 'floor' },
    'item.planted': { id: 0, kind: 'block', at: { x: 0, y: 400 }, span: 60 },
    'item.uprooted': { id: 0, kind: 'block' },
    'item.restored': { id: 0, kind: 'block' },
    'monkey.grabbed': { at: { x: 300, y: 650 } },
    'monkey.dropped': undefined,
    'monkey.thrown': { speed: 12 },
    'monkey.landed': { speed: 8 },
    'monkey.gripped': { id: 0, by: 'drag' },
    'monkey.stepped': { on: 'car' },
    'monkey.slipped': { cause: 'pulled' },
    'monkey.hit': { speed: 9, against: 'piece' },
    'monkey.left': { side: 'top' },
    'monkey.blasted': { bomb: 1 },
    'cig.lost': { cause: 'hit', at: { x: 500, y: 690 } },
    'cig.discarded': { at: { x: 500, y: 690 } },
    'cig.grabbed': { at: { x: 500, y: 690 } },
    'cig.withheld': undefined,
    'go.failed': { reason: 'no way' },
    'cig.snatched': undefined,
    'cig.lit': undefined,
    'misses.wished': { how: 'planted' },
    'tool.selected': { tool: 'bomb' },
    'bomb.placed': { id: 1, at: { x: 500, y: 300 } },
    'bomb.cancelled': { id: 1 },
    'bomb.exploded': { id: 1, at: { x: 500, y: 300 }, radius: 260, freed: [0] },
    'tornado.started': { x: 500 },
    'tornado.ended': undefined,
    'gravity.changed': { zero: true },
    'page.measured': undefined,
    'rebuild.requested': { seed: 42, count: 7 },
    'rebuild.finished': { finale: 'bow' },
    'chores.finished': undefined,
    'retreat.reached': undefined,
    'airliner.passing': undefined,
    'jet.passing': { at: { x: 640, y: 200 } },
    'plane.wished': { kind: 'airliner', seed: 0.42, turn: 7 },
    'squirrel.passing': { at: { x: 500, y: 640 } },
    'squirrel.wished': { run: 'letterbox' },
    'climb.wished': { to: [{ x: 300, y: 300 }] },
    'visitor.arrived': undefined,
    'visitor.idle': undefined,
    'behaviour.started': {
        actor: 'monkey',
        id: 'monkey/example',
        kind: 'activity',
        resumed: false,
    },
    'behaviour.ended': {
        actor: 'monkey',
        id: 'monkey/example',
        kind: 'activity',
        by: 'done',
    },
    'line.said': { actor: 'monkey', key: 'example', text: 'An example.' },
};

// A request for each of the monkey's, typed against the list so that a new request cannot be
// added without one.
const monkeySamples: {
    [Type in MonkeyRequestType]: Extract<MonkeyRequest, { type: Type }>;
} = {
    go: { type: 'go', to: { x: 600 }, pace: 'walk' },
    hang: { type: 'hang', ms: 1500 },
    visit: { type: 'visit', place: 'armchair', pace: 'walk' },
    face: { type: 'face', direction: 'left' },
    stand: { type: 'stand' },
    stop: { type: 'stop' },
    pose: { type: 'pose', pose: 'smoke', ms: 4000 },
    mood: { type: 'mood', mood: 'scared', ms: 1500 },
    watch: { type: 'watch', at: { x: 600, y: 40 }, ms: 1500 },
    duck: { type: 'duck', ms: 1500 },
    carry: { type: 'carry', piece: 0, pace: 'walk' },
    scoop: { type: 'scoop', pieces: [0, 1, 2, 3, 4], pace: 'run' },
    topple: { type: 'topple', ms: 300 },
    misplace: {
        type: 'misplace',
        pieces: [0, 1],
        how: 'swapped',
        gap: 100,
    },
    plant: { type: 'plant', piece: 0, side: 'right' },
    kick: { type: 'kick', pieces: [0, 1, 2], path: 'arc', pace: 'run' },
    place: { type: 'place', piece: 0, pace: 'walk' },
    strain: {
        type: 'strain',
        piece: 0,
        lifts: 1,
        angle: 0.14,
        ms: 1300,
    },
    drag: { type: 'drag', piece: 0, pace: 'walk' },
    send: { type: 'send', pieces: [0, 1, 2], path: 'arc', gap: 60 },
    drop: { type: 'drop' },
    enter: { type: 'enter', from: 'top' },
    lose: { type: 'lose', cause: 'hit' },
    jump: { type: 'jump', vx: 2, vy: -10 },
    fly: { type: 'fly' },
    pickup: { type: 'pickup' },
    discard: { type: 'discard' },
    relight: { type: 'relight' },
};

// The requests of each actor whose Motor the panel can drive, by the name the actor goes by.
export const requestSamples: Record<string, Record<string, MotorRequest>> = {
    monkey: monkeySamples,
};
