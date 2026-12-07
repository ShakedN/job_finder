import { ConflictException, Injectable, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Role } from '@jobradar/shared';
import { isValidObjectId, Model, mongo } from 'mongoose';
import { User, type UserDocument } from './user.schema';

const DUPLICATE_KEY = 11000;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(@InjectModel(User.name) private readonly userModel: Model<User>) {}

  /** Make sure the unique email index exists before the first write. */
  async onModuleInit(): Promise<void> {
    await this.userModel.createIndexes();
  }

  /**
   * Creates a user. The unique index is the source of truth for duplicates, so there is no
   * race-prone "check then insert".
   */
  async create(input: { email: string; passwordHash: string }): Promise<UserDocument> {
    try {
      return await this.userModel.create({
        email: normalizeEmail(input.email),
        passwordHash: input.passwordHash,
      });
    } catch (error) {
      if (error instanceof mongo.MongoServerError && error.code === DUPLICATE_KEY) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  /** Includes `passwordHash`; use only for credential checks. */
  findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email: normalizeEmail(email) })
      .select('+passwordHash')
      .exec();
  }

  findById(id: string): Promise<UserDocument | null> {
    if (!isValidObjectId(id)) return Promise.resolve(null);
    return this.userModel.findById(id).exec();
  }

  setRole(email: string, role: Role): Promise<UserDocument | null> {
    return this.userModel
      .findOneAndUpdate(
        { email: normalizeEmail(email) },
        { role },
        { new: true, runValidators: true },
      )
      .exec();
  }
}
