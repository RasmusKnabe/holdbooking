import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { Workshop } from './workshop.entity';
import { CreateWorkshopDto } from './dto/create-workshop.dto';
import { UpdateWorkshopDto } from './dto/update-workshop.dto';
import { QueryWorkshopsDto } from './dto/query-workshop.dto';

@Injectable()
export class WorkshopsService {
    constructor(
    @InjectRepository(Workshop)
    private readonly workshopsRepository: Repository<Workshop>,
    ) {}

    async findAll(query: QueryWorkshopsDto) {
        const { from, to, page, limit } = query;

        const where: FindOptionsWhere<Workshop> = {};
        if (from && to) {
            where.startsAt = Between(from, to);
        } else if (from) {
            where.startsAt = MoreThanOrEqual(from);
        } else if (to) {
            where.startsAt = LessThanOrEqual(to);
        }

        const [data, total] = await this.workshopsRepository.findAndCount({
            where,
            order: { startsAt: 'ASC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { data, total, page, limit };
    }

    async findOne(id: number) {
        const workshop = await this.workshopsRepository.findOne({ where: { id } });
        if (!workshop) {
            throw new NotFoundException(`Workshop med ID ${id} kunne ikke findes`);
        }
        return workshop;
    }

    async create(data: CreateWorkshopDto) {
        const workshop = this.workshopsRepository.create(data);
        return this.workshopsRepository.save(workshop);
    }

    async update(id: number, data: UpdateWorkshopDto) {
        const workshop = await this.findOne(id);
        Object.assign(workshop, data);
        return this.workshopsRepository.save(workshop);
    }

    async remove(id: number) {
        const workshop = await this.findOne(id);
        return this.workshopsRepository.remove(workshop);
    }


}
