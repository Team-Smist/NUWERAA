import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty } from 'class-validator';

export class DevLoginDto {
  @ApiProperty({
    example: 'demo-super@nuweraa.local',
    description: 'Email of existing registered user in database (local development only)',
  })
  @IsEmail()
  @IsNotEmpty()
  email: string;
}
