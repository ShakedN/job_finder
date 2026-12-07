import { Role } from '@jobradar/shared';
import { model, Types } from 'mongoose';
import { toUserResponse } from './user.mapper';
import { UserSchema } from './user.schema';

describe('user serialization', () => {
  const UserModel = model('UserMapperSpec', UserSchema);
  const doc = new UserModel({
    _id: new Types.ObjectId(),
    email: '  Dev@Example.COM ',
    passwordHash: '$argon2id$secret',
    role: Role.User,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  });

  it('toUserResponse exposes only public fields', () => {
    expect(toUserResponse(doc)).toEqual({
      id: doc._id.toString(),
      email: 'dev@example.com',
      role: 'user',
      createdAt: '2026-12-01T10:00:00.000Z',
    });
  });

  it('the schema lowercases and trims email and defaults role to user', () => {
    const plain = new UserModel({ email: ' A@B.CO ', passwordHash: 'h' });
    expect(plain.email).toBe('a@b.co');
    expect(plain.role).toBe(Role.User);
  });

  it('toJSON strips passwordHash and __v and maps _id to id', () => {
    const json = doc.toJSON() as Record<string, unknown>;
    expect(json).not.toHaveProperty('passwordHash');
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
    expect(json.id).toBe(doc._id.toString());
    expect(JSON.stringify(doc)).not.toContain('argon2');
  });
});
