import { BadRequestException } from '@nestjs/common';
import { ParseObjectIdPipe } from './parse-object-id.pipe';

describe('ParseObjectIdPipe', () => {
  const pipe = new ParseObjectIdPipe();

  it.each(['6750f1c2e4b0a1b2c3d4e5f6', '6750F1C2E4B0A1B2C3D4E5F6'])('accepts %s', (id) => {
    expect(pipe.transform(id)).toBe(id);
  });

  // 'abcdefghijkl' is 12 chars, which Mongoose's isValidObjectId would accept.
  it.each(['', 'abc', 'abcdefghijkl', '6750f1c2e4b0a1b2c3d4e5fz', '6750f1c2e4b0a1b2c3d4e5f6a', 42])(
    'rejects %p with 400',
    (id) => {
      expect(() => pipe.transform(id)).toThrow(BadRequestException);
    },
  );
});
