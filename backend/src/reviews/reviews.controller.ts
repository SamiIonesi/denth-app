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
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Auth } from '../common/decorators/auth.decorator';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/auth-user';
import { PaginationQueryDto } from '../common/pagination';
import { ReviewsService } from './reviews.service';

class CreateReviewDto {
  @Type(() => Number) @IsInt() appointmentId!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(5) score!: number;
  @IsOptional() @IsString() @MaxLength(1000) comment?: string;
}

class ApprovalDto {
  @IsBoolean() approved!: boolean;
}

@ApiTags('reviews')
@Controller()
export class ReviewsController {
  constructor(private readonly reviews: ReviewsService) {}

  @Post('reviews')
  @Auth('PATIENT')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReviewDto) {
    return this.reviews.create(user, dto);
  }

  @Get('doctors/:id/reviews')
  forDoctor(
    @Param('id', ParseIntPipe) id: number,
    @Query() q: PaginationQueryDto,
  ) {
    return this.reviews.forDoctor(id, q);
  }

  @Get('reviews')
  @Auth('ADMIN')
  adminList(@Query() q: PaginationQueryDto) {
    return this.reviews.adminList(q);
  }

  @Patch('reviews/:id/approval')
  @Auth('ADMIN')
  setApproval(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApprovalDto,
  ) {
    return this.reviews.setApproval(user.userId, id, dto.approved);
  }
}
