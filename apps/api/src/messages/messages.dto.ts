import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { MESSAGE_PRIORITIES, MessagePriority } from './message.entity';

/**
 * The DTO validates the shape (type, allowed fields, max size so huge texts
 * are not processed). Business rules live in message-rules.ts.
 */
export class SendMessageDto {
  @IsString()
  @MaxLength(4000)
  body: string;

  @IsOptional()
  @IsIn(MESSAGE_PRIORITIES)
  priority?: MessagePriority;
}

export class ListMessagesQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 50;

  /** Cursor from the previous response (`nextCursor`) to request older messages. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  before?: string;
}
