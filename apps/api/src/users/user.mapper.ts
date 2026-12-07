import type { UserResponse } from '@jobradar/shared';
import type { UserDocument } from './user.schema';

/** The only way a user leaves the API: an explicit allow-list of public fields. */
export function toUserResponse(user: UserDocument): UserResponse {
  return {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}
