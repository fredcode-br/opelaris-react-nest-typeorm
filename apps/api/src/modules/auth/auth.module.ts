import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessTokenService } from '../../common/auth/access-token.service.js';
import { CookieCsrfGuard } from '../../common/auth/cookie-csrf.guard.js';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard.js';
import { PasswordHasher } from '../../common/security/password-hasher.js';
import { UsersController } from '../users/users.controller.js';
import { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { Membership, Workspace } from '../workspaces/workspace.entity.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { Session } from './session.entity.js';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';
import { UserToken } from './user-token.entity.js';
import { UserTokensService } from './user-tokens.service.js';

/** Identidade e acesso: cadastro, sessões, perfil e o guard global de autenticação. */
@Module({
  imports: [TypeOrmModule.forFeature([User, Workspace, Membership, Session, UserToken])],
  controllers: [AuthController, SessionsController, UsersController],
  providers: [
    AccessTokenService,
    PasswordHasher,
    SessionsService,
    UserTokensService,
    AuthService,
    UsersService,
    CookieCsrfGuard,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
  exports: [AccessTokenService, SessionsService, AuthService, PasswordHasher],
})
export class AuthModule {}
