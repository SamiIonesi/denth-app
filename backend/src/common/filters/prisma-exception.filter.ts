import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { Prisma } from '../../../generated/prisma/client';

/**
 * Translates well-known database errors into proper HTTP responses
 * instead of a generic 500.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Unexpected database error.';

    switch (exception.code) {
      case 'P2002': // unique constraint
        status = HttpStatus.CONFLICT;
        message = 'A record with the same unique value already exists.';
        break;
      case 'P2039': // driver-adapter database error: RESTRICT foreign keys surface here (SQLSTATE 23001)
        if (!/foreign key/i.test(exception.message)) {
          this.logger.error(`${exception.code}: ${exception.message}`);
          break;
        }
        status = HttpStatus.CONFLICT;
        message =
          'The record is referenced by other data and cannot be changed.';
        break;
      case 'P2003': // foreign key violated (e.g. delete of a referenced row)
        status = HttpStatus.CONFLICT;
        message =
          'The record is referenced by other data and cannot be changed.';
        break;
      case 'P2025': // record not found
        status = HttpStatus.NOT_FOUND;
        message = 'The requested record was not found.';
        break;
      default:
        this.logger.error(`${exception.code}: ${exception.message}`);
    }

    response.status(status).json({
      statusCode: status,
      error: HttpStatus[status],
      message,
    });
  }
}
