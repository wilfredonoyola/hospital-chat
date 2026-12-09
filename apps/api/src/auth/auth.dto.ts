import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class StaffLoginDto {
  /** Badge code, e.g. ENF001 */
  @Transform(trim)
  @IsString()
  @Matches(/^[A-Za-z0-9]{3,12}$/, { message: 'Invalid code' })
  staffCode: string;

  // Login only validates the format: the secure PIN policy is applied when
  // PINs are created. Rejecting a weak PIN here would reveal the policy.
  /** 4 to 6 digit PIN */
  @IsString()
  @Matches(/^\d{4,6}$/, { message: 'The PIN must be 4 to 6 digits' })
  pin: string;
}

export class AdminLoginDto {
  @Transform(trim)
  @IsEmail({}, { message: 'Invalid email' })
  @MaxLength(254)
  email: string;

  @IsString()
  @MaxLength(200)
  password: string;
}
