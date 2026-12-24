import {
  Equals,
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

/**
 * Shape of the data a patient must send to self-register.
 * class-validator decorators below automatically check every
 * field before this data ever reaches our business logic code.
 */
export class RegisterPatientDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @IsString()
  @IsNotEmpty()
  phoneNo!: string;

  /** Explicit GDPR consent is mandatory (stored with a timestamp). */
  @IsBoolean()
  @Equals(true, { message: 'GDPR consent must be accepted.' })
  gdprConsent!: boolean;

  @IsOptional()
  @IsIn(['ro', 'en'])
  preferredLanguage?: 'ro' | 'en';
}
