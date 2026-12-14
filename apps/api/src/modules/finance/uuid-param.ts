import { HttpStatus, ParseUUIDPipe } from '@nestjs/common';

/** Id inválido é tratado como inexistente (404), igual a recurso de outro usuário. */
export const uuidParam = () => new ParseUUIDPipe({ errorHttpStatusCode: HttpStatus.NOT_FOUND });
