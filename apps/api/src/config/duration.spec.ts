import { durationToSeconds } from './duration';

describe('durationToSeconds', () => {
  it.each([
    ['30s', 30],
    ['15m', 900],
    ['1h', 3600],
    ['7d', 604800],
  ])('%s → %i seconds', (input, expected) => {
    expect(durationToSeconds(input)).toBe(expected);
  });

  it.each(['', '0m', '15', 'm', '1.5h', '10w', '-1h', ' 1h'])('rejects %p', (input) => {
    expect(() => durationToSeconds(input)).toThrow(/Invalid duration/);
  });
});
