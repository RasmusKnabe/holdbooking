import { Controller, Get, Post, Patch, Delete, Param, Body, Query, ParseIntPipe, HttpCode, UseGuards } from '@nestjs/common';
import { RolesGuard } from '../auth/roles.guard';
import { AuthGuard } from '../auth/auth.guard';
import { WorkshopsService } from './workshops.service';
import { CreateWorkshopDto } from './dto/create-workshop.dto';
import { QueryWorkshopsDto } from './dto/query-workshop.dto';
import { UpdateWorkshopDto } from './dto/update-workshop.dto';
import { Roles } from '../auth/roles.decorator';
import { UserRole } from '../users/user.entity';

@Controller('workshops')
@UseGuards(AuthGuard, RolesGuard)
export class WorkshopsController {
    constructor(private readonly workshopsService: WorkshopsService) {}

    @Get()
    findAll(@Query() query: QueryWorkshopsDto) {
        return this.workshopsService.findAll(query);
    }

    @Get(':id')
    findOne(@Param('id', ParseIntPipe) id: number) {
        return this.workshopsService.findOne(id);
    }

    @Post()
    @Roles(UserRole.Admin)
    create(@Body() dto: CreateWorkshopDto) {
        return this.workshopsService.create(dto);
    }

    @Patch(':id')
    @Roles(UserRole.Admin)
    update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateWorkshopDto) {
        return this.workshopsService.update(id, dto);
    }

    @Delete(':id')
    @Roles(UserRole.Admin)
    @HttpCode(204)
    remove(@Param('id', ParseIntPipe) id: number) {
        return this.workshopsService.remove(id);
    }
}
