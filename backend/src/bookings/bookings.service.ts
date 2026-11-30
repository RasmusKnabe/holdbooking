import { Injectable, NotFoundException, ConflictException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Workshop } from '../workshops/workshop.entity';
import { Booking } from './booking.entity';

@Injectable()
export class BookingsService {
    constructor(private readonly dataSource: DataSource) {}

    create(userId: number, workshopId: number) {
        return this.dataSource.transaction(async (manager) => {

            const workshop = await manager.findOne(Workshop, {
                where: { id: workshopId },
                lock: { mode: 'pessimistic_write' },
            });

            if (!workshop) {
                throw new NotFoundException('Holdet findes ikke');
            }

            if (workshop.startsAt <= new Date()) {
                throw new BadRequestException('Holdet er allerede startet');
            }

            if (await manager.exists(Booking, { where: { user: { id: userId }, workshop: { id: workshopId } } })) {
                throw new ConflictException('Du har allerede booket dette hold');
            }

            const bookingCount = await manager.count(Booking, { where: { workshop: { id: workshopId } } });
            if (bookingCount >= workshop.capacity) {
                throw new ConflictException('Holdet er fyldt');
            }

            const booking = manager.create(Booking, { user: { id: userId }, workshop });
            return manager.save(booking);
        });
    }

    findMine(userId: number) {
        return this.dataSource.getRepository(Booking).find({
            where: { user: { id: userId } },
            relations: { workshop: true },
            order: { workshop: { startsAt: 'ASC' } },
        });
    }

    async cancel(userId: number, bookingId: number) {
        const booking = await this.dataSource.getRepository(Booking).findOne({
            where: { id: bookingId },
            relations: { user: true, workshop: true },
        });

        if (!booking) {
            throw new NotFoundException('Bookingen findes ikke');
        }

        if (booking.user.id !== userId) {
            throw new ForbiddenException('Du kan kun aflyse dine egne bookinger');
        }

        if (booking.workshop.startsAt <= new Date()) {
            throw new BadRequestException('Holdet er allerede startet');
        }

        return this.dataSource.getRepository(Booking).remove(booking);
    }
}
