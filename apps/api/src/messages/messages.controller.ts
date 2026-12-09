import type { MessagePage, MessageView } from '@hospital-chat/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiTags } from '@nestjs/swagger';
import { AuthUser } from '../auth/auth-user';
import { CurrentUser } from '../auth/decorators';
import { ChatGateway } from './chat.gateway';
import { ListMessagesQueryDto, SendMessageDto } from './messages.dto';
import { MessagesService } from './messages.service';

@ApiTags('messages')
@ApiBearerAuth()
@ApiForbiddenResponse({
  description: 'You do not belong to the department, or cannot send urgent messages',
})
@Controller('departments/:departmentId/messages')
export class MessagesController {
  constructor(
    private readonly messages: MessagesService,
    private readonly chat: ChatGateway,
  ) {}

  @Post()
  async send(
    @Param('departmentId', ParseUUIDPipe) departmentId: string,
    @Body() dto: SendMessageDto,
    @CurrentUser() user: AuthUser,
  ): Promise<MessageView> {
    const message = await this.messages.send(user, departmentId, dto);
    // Emitted after saving: nobody receives a message over the socket that does not exist.
    this.chat.broadcastNewMessage(message);
    return message;
  }

  @Get()
  list(
    @Param('departmentId', ParseUUIDPipe) departmentId: string,
    @Query() query: ListMessagesQueryDto,
    @CurrentUser() user: AuthUser,
  ): Promise<MessagePage> {
    return this.messages.page(user.id, departmentId, query.limit, query.before);
  }
}
