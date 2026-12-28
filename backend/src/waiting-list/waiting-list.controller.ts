import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../common/auth-user';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JoinWaitingListDto } from './dto/waiting-list.dto';
import { WaitingListService } from './waiting-list.service';

@ApiTags('waiting-list')
@Controller('waiting-list')
@Auth('PATIENT')
export class WaitingListController {
  constructor(private readonly waitingList: WaitingListService) {}

  @Post()
  join(@CurrentUser() user: AuthUser, @Body() dto: JoinWaitingListDto) {
    return this.waitingList.join(user, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.waitingList.list(user);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.waitingList.remove(user, id);
  }
}
