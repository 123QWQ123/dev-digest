import { describe, expect, it } from 'vitest';
import { RunBus, parseLastEventId } from '../src/platform/sse.js';

describe('RunBus replay after reconnect (Live Log, Last-Event-ID)', () => {
  it('replays only the events after the last seen seq, then delivers live ones', () => {
    const bus = new RunBus();
    bus.publish('r1', 'info', 'one');
    bus.publish('r1', 'info', 'two');
    bus.publish('r1', 'info', 'three');

    const seen: number[] = [];
    const off = bus.subscribe('r1', (e) => seen.push(e.seq), 2);
    bus.publish('r1', 'info', 'four');
    off();

    // Expected: seq 1 and 2 were already shown before the reconnect → only 3 (missed) and 4 (live).
    expect(seen).toEqual([3, 4]);
  });

  it('replays the whole buffer for a first connection', () => {
    const bus = new RunBus();
    bus.publish('r1', 'info', 'one');
    bus.publish('r1', 'info', 'two');

    const seen: number[] = [];
    bus.subscribe('r1', (e) => seen.push(e.seq))();

    // Expected: no last seen id → every buffered event, in order.
    expect(seen).toEqual([1, 2]);
  });
});

describe('parseLastEventId', () => {
  it('reads a non-negative integer id', () => {
    // Expected: the SSE id we send is the event seq as a decimal string.
    expect(parseLastEventId('7')).toBe(7);
  });

  it('treats a missing, malformed or negative header as a first connection (0)', () => {
    // Expected: anything that is not a plain non-negative integer replays from the start.
    expect(parseLastEventId(undefined)).toBe(0);
    expect(parseLastEventId('abc')).toBe(0);
    expect(parseLastEventId('-3')).toBe(0);
    expect(parseLastEventId('2.5')).toBe(0);
    expect(parseLastEventId(['4', '9'])).toBe(0);
  });
});
