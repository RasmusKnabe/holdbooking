import { IsNotEmpty, IsOptional, IsString, MaxLength, IsDate, IsInt, Min  } from "class-validator";
import { Type } from "class-transformer";


export class CreateWorkshopDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(200)
    title: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    category?: string;

    @Type(() => Date)
    @IsDate()
    startsAt: Date;

    @IsInt()
    @Min(1)
    durationMin: number;

    @IsInt()
    @Min(1)
    capacity: number;

    @IsOptional()
    @IsString()
    @MaxLength(200)
    location?: string;
}