import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { randomUUID } from 'crypto';
import { diskStorage } from 'multer';
import type { Response } from 'express';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import {
  CreateTreatmentDto,
  TreatmentsQueryDto,
  UpdateMedicalRecordDto,
  UpdateTreatmentDto,
} from './dto/medical.dto';
import {
  ALLOWED_MIME,
  DocumentsService,
  MAX_UPLOAD_BYTES,
  UPLOAD_DIR,
} from './documents.service';
import { MedicalRecordsService } from './medical-records.service';
import { TreatmentsService } from './treatments.service';

@ApiTags('medical-records')
@Controller('medical-records')
export class MedicalRecordsController {
  constructor(private readonly records: MedicalRecordsService) {}

  @Get('me')
  @Auth('PATIENT')
  mine(@CurrentUser() user: AuthUser) {
    return this.records.getMine(user);
  }

  @Get('patient/:patientId')
  @Auth('DOCTOR')
  get(
    @CurrentUser() user: AuthUser,
    @Param('patientId', ParseIntPipe) patientId: number,
  ) {
    return this.records.getForPatient(user, patientId);
  }

  @Put('patient/:patientId')
  @Auth('DOCTOR')
  update(
    @CurrentUser() user: AuthUser,
    @Param('patientId', ParseIntPipe) patientId: number,
    @Body() dto: UpdateMedicalRecordDto,
  ) {
    return this.records.update(user, patientId, dto);
  }
}

@ApiTags('treatments')
@Controller('treatments')
export class TreatmentsController {
  constructor(
    private readonly treatments: TreatmentsService,
    private readonly documents: DocumentsService,
  ) {}

  @Post()
  @Auth('DOCTOR')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateTreatmentDto) {
    return this.treatments.create(user, dto);
  }

  @Get()
  @Auth('DOCTOR', 'PATIENT')
  list(@CurrentUser() user: AuthUser, @Query() q: TreatmentsQueryDto) {
    return this.treatments.list(user, q);
  }

  @Get(':id')
  @Auth('DOCTOR', 'PATIENT')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.treatments.get(user, id);
  }

  @Patch(':id')
  @Auth('DOCTOR')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTreatmentDto,
  ) {
    return this.treatments.update(user, id, dto);
  }

  @Delete(':id')
  @Auth('DOCTOR')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.treatments.remove(user, id);
  }

  // ---- documents attached to a treatment

  @Get(':id/documents')
  @Auth('DOCTOR', 'PATIENT')
  listDocuments(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.documents.list(user, id);
  }

  /** multipart/form-data with fields: file (pdf/png/jpg, max 10 MB) and type. */
  @Post(':id/documents')
  @Auth('DOCTOR')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        type: { type: 'string' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: diskStorage({
        destination: UPLOAD_DIR,
        // Random name, extension chosen by us from the MIME type.
        filename: (_req, file, cb) =>
          cb(null, `${randomUUID()}${ALLOWED_MIME[file.mimetype] ?? ''}`),
      }),
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
      fileFilter: (_req, file, cb) =>
        ALLOWED_MIME[file.mimetype]
          ? cb(null, true)
          : cb(new BadRequestException('Only PDF, PNG or JPEG files.'), false),
    }),
  )
  upload(
    @CurrentUser() user: AuthUser,
    // Raw values on purpose: pipes run AFTER the file is already on disk, so
    // validation happens inside the service, which deletes rejected uploads.
    @Param('id') id: string,
    @Body('type') type: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.documents.upload(user, id, type, file);
  }
}

@ApiTags('documents')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get(':id/download')
  @Auth('DOCTOR', 'PATIENT')
  async download(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { stream, mime, filename } = await this.documents.download(user, id);
    res.set({
      'Content-Type': mime,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    return stream;
  }

  @Delete(':id')
  @Auth('DOCTOR')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.documents.remove(user, id);
  }
}
