import { Controller, Get, UnauthorizedException } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import type { UserResponse } from '@jobradar/shared';
import type { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { toUserResponse } from './user.mapper';
import { UserResponseDto } from './user-response.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@Controller()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOkResponse({ type: UserResponseDto })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired token' })
  async me(@CurrentUser() authUser: AuthUser): Promise<UserResponse> {
    // Read from the DB rather than trusting the token, so deleted users lose access.
    const user = await this.usersService.findById(authUser.id);
    if (!user) throw new UnauthorizedException('User no longer exists');
    return toUserResponse(user);
  }
}
