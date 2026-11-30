import { Controller, Post, Param, Delete, Get, HttpCode, ParseIntPipe, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { BookingsService } from './bookings.service';
import type { AuthRequest } from '../auth/auth.types';

@Controller()
@UseGuards(AuthGuard)
export class BookingsController {
    constructor(private readonly bookingsService: BookingsService) {}

    @Post('workshops/:id/bookings')
    create(@Param('id', ParseIntPipe) workshopId: number, @Req() req: AuthRequest) {
        return this.bookingsService.create(req.user.sub, workshopId);
    }

    // GET me/bookings      → findMine(req.user.sub)
    @Get('me/bookings')
    findMine(@Req() req: AuthRequest) {
        return this.bookingsService.findMine(req.user.sub);
    }

    // DELETE bookings/:id  → cancel(req.user.sub, id), med @HttpCode(204)
    @Delete('bookings/:id')
    @HttpCode(204)
    cancel(@Param('id', ParseIntPipe) bookingId: number, @Req() req: AuthRequest) {
        return this.bookingsService.cancel(req.user.sub, bookingId);
    }
}
