import { Controller, Get, Post, Patch, Body, Param, Query, Req, Headers, UseGuards } from '@nestjs/common';
import { OrdersService, CreateOrderDto } from './orders.service';
import { JwtAuthGuard } from '../../common/auth/jwt-auth.guard';
import { RolesGuard } from '../../common/auth/roles.guard';
import { Roles } from '../../common/auth/roles.decorator';
import { R2StorageService } from '../../common/storage/r2.service';

@Controller('api/v1/pos')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'STAFF')
export class OrdersController {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly r2: R2StorageService,
  ) {}

  @Get('customers/search')
  searchCustomers(@Req() req: any, @Query('q') q: string) {
    return this.ordersService.searchCustomer(req.user.tenantId, q || '');
  }

  @Post('uploads/presign')
  presignUpload(@Req() req: any, @Body() body: { contentType?: string }) {
    return this.r2.createPresignedUpload(req.user.tenantId, body.contentType);
  }

  @Get('orders')
  listOrders(@Req() req: any, @Query('q') q?: string, @Query('status') status?: string) {
    return this.ordersService.listOrders(req.user.tenantId, q, status);
  }

  @Post('orders')
  createOrder(
    @Req() req: any,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() dto: CreateOrderDto,
  ) {
    return this.ordersService.createOrder(req.user.tenantId, {
      ...dto,
      idempotencyKey: idempotencyKey || dto.idempotencyKey,
    });
  }

  @Patch('orders/:id/ready')
  markReady(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { rackLocation: string },
  ) {
    return this.ordersService.markReady(req.user.tenantId, id, body.rackLocation);
  }

  @Post('orders/:id/deliver')
  recordPaymentAndDeliver(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { paymentMode: 'CASH' | 'UPI'; amountPaidNow: number; deliverNow?: boolean },
  ) {
    return this.ordersService.recordPaymentAndDeliver(
      req.user.tenantId,
      id,
      body.paymentMode,
      body.amountPaidNow,
      body.deliverNow ?? true,
    );
  }

  @Patch('orders/:id/cancel')
  @Roles('OWNER')
  cancelOrder(@Req() req: any, @Param('id') id: string) {
    return this.ordersService.cancelOrder(req.user.tenantId, id);
  }
}
