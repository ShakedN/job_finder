import { ApiProperty } from '@nestjs/swagger';
import { type LoginRequest, PASSWORD_MAX_LENGTH } from '@jobradar/shared';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NormalizeEmail } from './normalize-email.transform';

export class LoginDto implements LoginRequest {
  @ApiProperty({ example: 'dev@example.com' })
  @NormalizeEmail()
  @IsEmail({}, { message: 'email must be a valid email address' })
  email: string;

  @ApiProperty({ example: 'correct-horse-battery' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password: string;
}
