import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request } from 'express';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import {
  CreatePaymentDto,
  PaymentsQueryDto,
  StartOnlinePaymentDto,
} from './dto/payments.dto';
import { PaymentGateway } from './payment-gateway.service';
import { PaymentsService } from './payments.service';
import type { StripeEvent } from './payments.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly gateway: PaymentGateway,
  ) {}

  /** Payment taken at the clinic (doctor / admin). */
  @Post()
  @Auth('DOCTOR', 'ADMIN')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePaymentDto) {
    return this.payments.createManual(user, dto);
  }

  /** Patient pays online; response contains `checkoutUrl` to redirect to. */
  @Post('online')
  @Auth('PATIENT')
  startOnline(
    @CurrentUser() user: AuthUser,
    @Body() dto: StartOnlinePaymentDto,
  ) {
    return this.payments.startOnline(user, dto);
  }

  /** Fake checkout confirmation (only when no Stripe key is configured). */
  @Post(':id/mock-confirm')
  @Auth('PATIENT')
  @HttpCode(HttpStatus.OK)
  mockConfirm(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.payments.mockConfirm(user, id);
  }

  @Post(':id/refund')
  @Auth('DOCTOR', 'ADMIN')
  @HttpCode(HttpStatus.OK)
  refund(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.payments.refund(user, id);
  }

  @Get()
  @Auth('PATIENT', 'DOCTOR', 'ADMIN')
  list(@CurrentUser() user: AuthUser, @Query() q: PaymentsQueryDto) {
    return this.payments.list(user, q);
  }

  @Get(':id')
  @Auth('PATIENT', 'DOCTOR', 'ADMIN')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.payments.get(user, id);
  }

  /** Stripe calls this URL; authenticity is proven by the signature header. */
  @Post('webhook/stripe')
  @SkipThrottle()
  @HttpCode(HttpStatus.OK)
  async stripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ) {
    if (
      !req.rawBody ||
      !this.gateway.verifyStripeSignature(req.rawBody, signature)
    ) {
      throw new BadRequestException('Invalid signature.');
    }
    await this.payments.handleStripeEvent(
      JSON.parse(req.rawBody.toString('utf8')) as StripeEvent,
    );
    return { received: true };
  }
}
