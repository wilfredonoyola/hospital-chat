import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
} from 'class-validator';
import { STAFF_ROLES, type StaffRole } from './role';
import { IsSecurePin } from './pin-policy';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export class CreateUserDto {
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  fullName: string;

  /** SUPERVISOR or STAFF only: the API does not create administrators. */
  @IsIn(STAFF_ROLES, { message: 'The role must be SUPERVISOR or STAFF' })
  role: StaffRole;

  @Transform(upper)
  @IsString()
  @Matches(/^[A-Z0-9]{3,12}$/, { message: 'The code must be 3 to 12 letters or numbers' })
  staffCode: string;

  @IsSecurePin()
  pin: string;

  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  departmentIds: string[];
}

export class UpdateUserDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @IsOptional()
  @IsIn(STAFF_ROLES, { message: 'The role must be SUPERVISOR or STAFF' })
  role?: StaffRole;

  /** false deactivates the account and closes all its sessions instantly. */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  /** Replaces the current departments with these. */
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  departmentIds?: string[];
}

export class ResetPinDto {
  @IsSecurePin()
  pin: string;
}
