import { BadRequestException, Injectable, type PipeTransform } from '@nestjs/common';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/** Rejects malformed MongoDB ids with 400 before they reach the database. */
@Injectable()
export class ParseObjectIdPipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (typeof value !== 'string' || !OBJECT_ID.test(value)) {
      throw new BadRequestException('Invalid id');
    }
    return value;
  }
}
