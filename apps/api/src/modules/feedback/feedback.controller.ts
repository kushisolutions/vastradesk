import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  Headers,
} from '@nestjs/common';
import { verifyRequestSession } from '../../common/auth/session.util';
import {
  FeedbackService,
  SubmitFeedbackInput,
} from './feedback.service';

@Controller('api/v1/public/feedback')
export class PublicFeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Get(':token')
  async getFeedbackForm(@Param('token') token: string) {
    return this.feedbackService.getPublicFeedbackContext(token);
  }

  @Post(':token')
  async submitFeedback(
    @Param('token') token: string,
    @Body() body: SubmitFeedbackInput,
  ) {
    return this.feedbackService.submitPublicFeedback(token, body);
  }
}

@Controller('api/v1/feedback')
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  private requireOwnerOrAdmin(req: any, authHeader?: string) {
    const claims = verifyRequestSession(req, authHeader);
    const role = String(claims.role || '').toUpperCase();
    if (role !== 'OWNER' && role !== 'SUPER_ADMIN') {
      throw new ForbiddenException(
        'Only store owners can access Customer Feedback Analytics.',
      );
    }
    if (!claims.tenantId) {
      throw new ForbiddenException('Store context is required.');
    }
    return claims;
  }

  @Get('summary')
  async getSummary(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('range') range?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('rating') rating?: string,
    @Query('orderId') orderId?: string,
    @Query('search') search?: string,
  ) {
    const claims = this.requireOwnerOrAdmin(req, authHeader);
    return this.feedbackService.getProFeedbackSummary(claims.tenantId!, {
      range,
      from,
      to,
      rating,
      orderId,
      search,
    });
  }

  @Get('export/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="vastradesk-customer-feedback.csv"',
  )
  async exportCsv(
    @Req() req: any,
    @Headers('authorization') authHeader?: string,
    @Query('range') range?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('rating') rating?: string,
    @Query('orderId') orderId?: string,
    @Query('search') search?: string,
  ) {
    const claims = this.requireOwnerOrAdmin(req, authHeader);
    return this.feedbackService.exportProFeedbackCsv(claims.tenantId!, {
      range,
      from,
      to,
      rating,
      orderId,
      search,
    });
  }

  @Get(':id')
  async getById(
    @Req() req: any,
    @Headers('authorization') authHeader: string | undefined,
    @Param('id') id: string,
  ) {
    const claims = this.requireOwnerOrAdmin(req, authHeader);
    return this.feedbackService.getProFeedbackById(claims.tenantId!, id);
  }
}
