import { HttpStatus } from '@nestjs/common';
import { AppException } from '../../common/exceptions/app.exception.js';

/** Erros de autenticação e conta, com mensagens prontas para o usuário. */
export const AuthErrors = {
  invalidCredentials: () =>
    new AppException('INVALID_CREDENTIALS', 'E-mail ou senha incorretos.', HttpStatus.UNAUTHORIZED),
  sessionInvalid: () =>
    new AppException(
      'SESSION_INVALID',
      'Sua sessão expirou. Entre novamente.',
      HttpStatus.UNAUTHORIZED,
    ),
  emailInUse: () =>
    new AppException(
      'EMAIL_IN_USE',
      'Este e-mail já está cadastrado. Entre ou recupere sua senha.',
      HttpStatus.CONFLICT,
      [{ path: 'email', message: 'Este e-mail já está cadastrado.' }],
    ),
  newEmailInUse: () =>
    new AppException(
      'EMAIL_IN_USE',
      'Este e-mail já está em uso por outra conta.',
      HttpStatus.CONFLICT,
      [{ path: 'newEmail', message: 'Este e-mail já está em uso.' }],
    ),
  sameEmail: () =>
    new AppException(
      'SAME_EMAIL',
      'Este já é o e-mail da sua conta.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'newEmail', message: 'Este já é o e-mail da sua conta.' }],
    ),
  wrongCurrentPassword: () =>
    new AppException(
      'WRONG_PASSWORD',
      'A senha atual está incorreta.',
      HttpStatus.UNPROCESSABLE_ENTITY,
      [{ path: 'currentPassword', message: 'Senha incorreta.' }],
    ),
  invalidLink: () =>
    new AppException(
      'INVALID_LINK',
      'Este link é inválido, já foi usado ou expirou. Solicite um novo.',
      HttpStatus.UNPROCESSABLE_ENTITY,
    ),
  csrf: () =>
    new AppException(
      'FORBIDDEN',
      'Requisição recusada por segurança. Recarregue a página.',
      HttpStatus.FORBIDDEN,
    ),
  /** Q-25: a demonstração não mexe em e-mail, senha nem exclusão de conta. */
  demoRestricted: () =>
    new AppException(
      'DEMO_RESTRICTED',
      'Na demonstração não é possível alterar e-mail, senha nem excluir a conta. Para encerrar, use "Sair da demonstração".',
      HttpStatus.FORBIDDEN,
    ),
  notDemo: () =>
    new AppException('NOT_DEMO', 'Esta conta não é uma demonstração.', HttpStatus.FORBIDDEN),
};

export function isUniqueViolation(error: unknown, constraint: string): boolean {
  const driverError = (error as { driverError?: { code?: string; constraint?: string } })
    .driverError;
  return driverError?.code === '23505' && driverError.constraint === constraint;
}
