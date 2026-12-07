import { ApiProperty } from '@nestjs/swagger';
import type { AuthResponse } from '@jobradar/shared';
import { UserResponseDto } from '../../users/user-response.dto';

export class AuthResponseDto implements AuthResponse {
  @ApiProperty({ description: 'JWT access token; send as `Authorization: Bearer <token>`' })
  accessToken: string;

  @ApiProperty({ enum: ['Bearer'] })
  tokenType: 'Bearer';

  @ApiProperty({ example: '1h' })
  expiresIn: string;

  @ApiProperty({ type: UserResponseDto })
  user: UserResponseDto;
}
