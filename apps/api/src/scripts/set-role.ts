/**
 * Promote or demote a user: `npm run user:set-role -w @jobradar/api -- <email> <user|admin>`
 * In Docker: `docker compose exec api node dist/scripts/set-role.js <email> admin`
 * Roles can't be changed through the HTTP API on purpose.
 */
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { Role } from '@jobradar/shared';
import { AppModule } from '../app.module';
import { UsersService } from '../users/users.service';

async function main(): Promise<void> {
  const [email, role] = process.argv.slice(2);
  const roles = Object.values<string>(Role);
  if (!email || !role || !roles.includes(role)) {
    console.error(`Usage: set-role <email> <${roles.join('|')}>`);
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const user = await app.get(UsersService).setRole(email, role as Role);
    if (!user) {
      console.error(`No user with email ${email}`);
      process.exitCode = 1;
    } else {
      console.log(`${user.email} is now ${user.role}`);
    }
  } finally {
    await app.close();
  }
}

void main();
