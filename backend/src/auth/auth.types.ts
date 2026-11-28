import { Request } from 'express';
import { UserRole } from '../users/user.entity';

export interface JwtPayload {
    sub: number;
    role: UserRole;
}

export interface AuthRequest extends Request {
    user: JwtPayload;
}