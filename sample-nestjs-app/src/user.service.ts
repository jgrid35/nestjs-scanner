import { Injectable } from '@nestjs/common';
import { EmailService } from './email.service';
import { DatabaseService } from './database.service';
import { CreateUserDto } from './create-user.dto';

export interface User {
  id: number;
  name: string;
  email: string;
}

@Injectable()
export class UserService {
  constructor(
    private readonly emailService: EmailService,
    private readonly databaseService: DatabaseService
  ) {}

  async findAll(): Promise<User[]> {
    return this.databaseService.findAllUsers();
  }

  async findOne(id: number): Promise<User> {
    const user = await this.databaseService.findUserById(id);
    if (!user) {
      throw new Error('User not found');
    }
    return user;
  }

  async create(createUserDto: CreateUserDto): Promise<User> {
    const user = await this.databaseService.createUser(createUserDto);
    this.emailService.sendEmail(user.email, 'Welcome!', 'Welcome to our app');
    return user;
  }

  async sendWelcomeEmail(userId: number): Promise<boolean> {
    const user = await this.findOne(userId);
    return this.emailService.sendWelcomeEmail(user.email, user.name);
  }
}