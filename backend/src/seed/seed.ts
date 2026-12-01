import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { fakerDA as faker } from '@faker-js/faker';
import { AppModule } from '../app.module';
import { User, UserRole } from '../users/user.entity';
import { Workshop } from '../workshops/workshop.entity';
import { Booking } from '../bookings/booking.entity';
import { workshopsData } from './workshops.data';
import { BCRYPT_ROUNDS } from '../auth/auth.constants';

async function seed() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const dataSource = app.get(DataSource);

    // 1. Tøm tabellerne
    await dataSource.query('TRUNCATE bookings, workshops, users RESTART IDENTITY CASCADE');

    // 2. Opret brugere
    const usersRepo = dataSource.getRepository(User);
    const passwordHash = await bcrypt.hash('Password123', BCRYPT_ROUNDS);

    const admin = usersRepo.create({
        email: 'admin@holdbooking.test',
        name: 'Admin',
        role: UserRole.Admin,
        passwordHash,
    });

    const members: User[] = [];
    for (let i = 0; i < 24; i++) {
        members.push(
            usersRepo.create({
            email: `medlem${i + 1}@holdbooking.test`,
            name: faker.person.fullName(),
            passwordHash,
        }),
        );
    }

    const [, ...savedMembers] = await usersRepo.save([admin, ...members]);

    // 3. Opret workshops
    const workshopsRepo = dataSource.getRepository(Workshop);

    const workshops = workshopsData.map((w) => {
        const startsAt = new Date();
        startsAt.setDate(startsAt.getDate() + w.daysFromNow);
        startsAt.setHours(w.hour, 0, 0, 0);

        return workshopsRepo.create({
            title: w.title,
            description: w.description,
            category: w.category,
            startsAt,
            durationMin: w.durationMin,
            capacity: w.capacity,
            location: w.location,
        });
    });

    const savedWorkshops = await workshopsRepo.save(workshops);

    // 4. Opret bookinger
    const bookingsRepo = dataSource.getRepository(Booking);
    const bookings: Booking[] = [];

    savedWorkshops.forEach((workshop, i) => {
        let count: number;
        if (i === 0) {
            count = workshop.capacity;
        } else if (i === 1) {
            count = workshop.capacity - 1;
        } else {
            count = faker.number.int({ min: 0, max: Math.min(workshop.capacity, 6) });
        }

        const chosen = faker.helpers.arrayElements(savedMembers, count);
        for (const user of chosen) {
            bookings.push(bookingsRepo.create({ user, workshop }));
        }
    });

    await bookingsRepo.save(bookings);

    console.log(`Seed færdig: ${savedMembers.length + 1} brugere, ${savedWorkshops.length} workshops, ${bookings.length} bookinger`);

    await app.close();
}

void seed();