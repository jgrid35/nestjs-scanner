import { Injectable } from '@nestjs/common';

@Injectable()
export class EmailService {
  async sendEmail(to: string, subject: string, body: string): Promise<boolean> {
    // Simulate email sending
    console.log(`Sending email to ${to}: ${subject}`);
    return true;
  }

  async sendWelcomeEmail(to: string, name: string): Promise<boolean> {
    const subject = 'Welcome to our platform!';
    const body = `Hello ${name}, welcome to our platform!`;
    return this.sendEmail(to, subject, body);
  }

  async sendPasswordResetEmail(to: string, resetToken: string): Promise<boolean> {
    const subject = 'Password Reset';
    const body = `Use this token to reset your password: ${resetToken}`;
    return this.sendEmail(to, subject, body);
  }
}