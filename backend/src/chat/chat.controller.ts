import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { ChatService } from './chat.service';

class SendMessageDto {
  @Type(() => Number) @IsInt() receiverId!: number;
  @IsString() @IsNotEmpty() @MaxLength(2000) content!: string;
}

class HistoryQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() beforeId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

@ApiTags('chat')
@Controller('chat')
@Auth('PATIENT', 'DOCTOR', 'ASSISTANT')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('contacts')
  contacts(@CurrentUser() user: AuthUser) {
    return this.chat.contacts(user.userId, user.role);
  }

  @Get('conversations')
  conversations(@CurrentUser() user: AuthUser) {
    return this.chat.conversations(user.userId);
  }

  @Get('messages/:userId')
  history(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseIntPipe) otherId: number,
    @Query() q: HistoryQueryDto,
  ) {
    return this.chat.history(user.userId, otherId, q.beforeId, q.limit);
  }

  @Post('messages')
  send(@CurrentUser() user: AuthUser, @Body() dto: SendMessageDto) {
    return this.chat.send(user.userId, dto.receiverId, dto.content);
  }

  @Patch('messages/:userId/read')
  markRead(
    @CurrentUser() user: AuthUser,
    @Param('userId', ParseIntPipe) otherId: number,
  ) {
    return this.chat.markRead(user.userId, otherId);
  }
}
