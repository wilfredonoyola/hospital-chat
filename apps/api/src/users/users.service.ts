import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { toUserResponse, UserResponse } from './user.response';
import { User } from './user.entity';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private readonly users: Repository<User>) {}

  /** Current user's profile with their active departments (the ones shown in the chat). */
  async getProfile(userId: string): Promise<UserResponse> {
    const user = await this.users.findOne({
      where: { id: userId },
      relations: { departments: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    user.departments = user.departments.filter((department) => department.isActive);
    return toUserResponse(user);
  }
}
