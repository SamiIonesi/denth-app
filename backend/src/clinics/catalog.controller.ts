import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional } from 'class-validator';
import { Auth } from '../common/decorators/auth.decorator';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateCityDto,
  CreateSpecializationDto,
  UpdateSpecializationDto,
} from './dto/clinic.dto';

class CountyQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() countryId?: number;
}
class CityQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() countyId?: number;
}

/** Reference data: countries, counties, cities (used by forms). */
@ApiTags('geo')
@Controller('geo')
export class GeoController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('countries')
  countries() {
    return this.prisma.country.findMany({ orderBy: { name: 'asc' } });
  }

  @Get('counties')
  counties(@Query() q: CountyQueryDto) {
    return this.prisma.county.findMany({
      where: { countryId: q.countryId },
      orderBy: { name: 'asc' },
    });
  }

  @Get('cities')
  cities(@Query() q: CityQueryDto) {
    return this.prisma.city.findMany({
      where: { countyId: q.countyId },
      orderBy: { name: 'asc' },
    });
  }

  @Post('cities')
  @Auth('ADMIN')
  createCity(@Body() dto: CreateCityDto) {
    return this.prisma.city.create({ data: dto });
  }
}

@ApiTags('specializations')
@Controller('specializations')
export class SpecializationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.specialization.findMany({ orderBy: { name: 'asc' } });
  }

  @Post()
  @Auth('ADMIN')
  create(@Body() dto: CreateSpecializationDto) {
    return this.prisma.specialization.create({ data: dto });
  }

  @Patch(':id')
  @Auth('ADMIN')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateSpecializationDto,
  ) {
    return this.prisma.specialization.update({ where: { id }, data: dto });
  }

  @Delete(':id')
  @Auth('ADMIN')
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.prisma.specialization.delete({ where: { id } });
    return { message: 'Specialization deleted.' };
  }
}
