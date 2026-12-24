import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { InvitationsService } from './invitations.service';

@ApiTags('invitations')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  /** Admin invites a doctor / assistant / admin by email. */
  @Post()
  @Auth('ADMIN')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateInvitationDto) {
    return this.invitations.create(user.userId, dto);
  }

  @Get()
  @Auth('ADMIN')
  list() {
    return this.invitations.list();
  }

  @Delete(':id')
  @Auth('ADMIN')
  revoke(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.invitations.revoke(user.userId, id);
  }

  /** Public: check an invitation token (used by the "accept" page). */
  @Get('validate')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  validate(@Query('token') token: string) {
    return this.invitations.validate(token);
  }

  /** Public: invitee sets a password and creates the account. */
  @Post('accept')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.CREATED)
  accept(@Body() dto: AcceptInvitationDto) {
    return this.invitations.accept(dto);
  }
}
