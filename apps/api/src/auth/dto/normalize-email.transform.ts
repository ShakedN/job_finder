import { Transform } from 'class-transformer';

/** Trims and lowercases an email before validation. Non-strings pass through to fail validation. */
export const NormalizeEmail = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  );
