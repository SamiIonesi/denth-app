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
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import {
  CreateMedicalServiceDto,
  SetPriceDto,
  UpdateMedicalServiceDto,
} from './dto/medical-service.dto';
import { MedicalServicesService } from './medical-services.service';

class ServicesQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() specializationId?: number;
}

@ApiTags('medical-services')
@Controller('medical-services')
export class MedicalServicesController {
  constructor(private readonly services: MedicalServicesService) {}

  @Get()
  list(@Query() q: ServicesQueryDto) {
    return this.services.list(q.specializationId);
  }

  @Post()
  @Auth('ADMIN')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateMedicalServiceDto) {
    return this.services.create(user.userId, dto);
  }

  @Patch(':id')
  @Auth('ADMIN')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateMedicalServiceDto,
  ) {
    return this.services.update(user.userId, id, dto);
  }

  @Delete(':id')
  @Auth('ADMIN')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.services.remove(user.userId, id);
  }
}

/** Price list of a clinic. */
@ApiTags('medical-services')
@Controller('clinics/:clinicId/services')
export class ClinicServicesController {
  constructor(private readonly services: MedicalServicesService) {}

  @Get()
  priceList(@Param('clinicId', ParseIntPipe) clinicId: number) {
    return this.services.priceList(clinicId);
  }

  @Put(':serviceId')
  @Auth('ADMIN')
  setPrice(
    @CurrentUser() user: AuthUser,
    @Param('clinicId', ParseIntPipe) clinicId: number,
    @Param('serviceId', ParseIntPipe) serviceId: number,
    @Body() dto: SetPriceDto,
  ) {
    return this.services.setPrice(user.userId, clinicId, serviceId, dto.price);
  }

  @Delete(':serviceId')
  @Auth('ADMIN')
  removePrice(
    @CurrentUser() user: AuthUser,
    @Param('clinicId', ParseIntPipe) clinicId: number,
    @Param('serviceId', ParseIntPipe) serviceId: number,
  ) {
    return this.services.removePrice(user.userId, clinicId, serviceId);
  }
}
