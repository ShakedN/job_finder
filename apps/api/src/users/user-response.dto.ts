import { ApiProperty } from '@nestjs/swagger';
import { Role, type UserResponse } from '@jobradar/shared';

export class UserResponseDto implements UserResponse {
  @ApiProperty({ example: '6750f1c2e4b0a1b2c3d4e5f6' })
  id: string;

  @ApiProperty({ example: 'dev@example.com' })
  email: string;

  @ApiProperty({ enum: Object.values(Role), example: Role.User })
  role: Role;

  @ApiProperty({ format: 'date-time' })
  createdAt: string;
}
