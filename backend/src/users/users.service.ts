import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

@Injectable()
export class UsersService {
    constructor(@InjectRepository(User) 
    private readonly usersRepository: Repository<User>) 
    {}

    findByEmail(email: string) {
        return this.usersRepository.findOne({
            where: { email },
            select: { id: true, email: true, name: true, role: true, passwordHash: true },
        });
    }

    create(data: { email: string; name: string; passwordHash: string }) {
        const user = this.usersRepository.create(data);
        return this.usersRepository.save(user);
    }

    findById(id: number) {
        return this.usersRepository.findOne({ where: { id } });
    }
}
