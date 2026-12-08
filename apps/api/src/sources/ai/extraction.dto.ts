import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

/** One job as the AI returned it. Validated before anything reaches the job pool. */
export class ExtractedJobDto {
  @IsInt()
  @Min(1)
  linkId!: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  department?: string | null;

  @IsOptional()
  @IsBoolean()
  isRemote?: boolean | null;

  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  description?: string | null;
}
