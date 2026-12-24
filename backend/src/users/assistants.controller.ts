import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Auth } from '../common/decorators/auth.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { AdminUpdateAssistantDto } from './dto/users.dto';

@ApiTags('assistants')
@Controller('assistants')
@Auth('ADMIN')
export class AssistantsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  list() {
    return this.prisma.assistant.findMany({
      include: {
        clinic: { select: { id: true, name: true } },
        user: { select: { email: true, active: true } },
      },
      orderBy: { id: 'asc' },
    });
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AdminUpdateAssistantDto,
  ) {
    return this.prisma.assistant.update({ where: { id }, data: dto });
  }
}
