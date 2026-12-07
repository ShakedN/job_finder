import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AuthResponse } from '@jobradar/shared';
import type { EnvironmentVariables } from '../config/env.validation';
import { toUserResponse } from '../users/user.mapper';
import type { UserDocument } from '../users/user.schema';
import { UsersService } from '../users/users.service';
import type { JwtPayload } from './auth-user';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import { PasswordHasher } from './password-hasher.service';

export const INVALID_CREDENTIALS = 'Invalid email or password';

@Injectable()
export class AuthService {
  /** Verified against when the email is unknown, so timing doesn't reveal which emails exist. */
  private dummyHash?: Promise<string>;

  constructor(
    private readonly usersService: UsersService,
    private readonly passwordHasher: PasswordHasher,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<EnvironmentVariables, true>,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const passwordHash = await this.passwordHasher.hash(dto.password);
    const user = await this.usersService.create({ email: dto.email, passwordHash });
    return this.issueToken(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    if (!user) {
      await this.passwordHasher.verify(await this.getDummyHash(), dto.password);
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    const valid = await this.passwordHasher.verify(user.passwordHash, dto.password);
    if (!valid) throw new UnauthorizedException(INVALID_CREDENTIALS);
    return this.issueToken(user);
  }

  private async issueToken(user: UserDocument): Promise<AuthResponse> {
    const payload: JwtPayload = { sub: user._id.toString(), email: user.email, role: user.role };
    return {
      accessToken: await this.jwtService.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_EXPIRES_IN', { infer: true }),
      user: toUserResponse(user),
    };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.passwordHasher.hash('timing-equalizer-not-a-real-password');
    return this.dummyHash;
  }
}
