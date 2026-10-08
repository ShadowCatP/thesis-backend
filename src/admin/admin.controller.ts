import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AdminGuard } from './admin.guard';
import { AdminUsersService } from './admin-users.service';
import { AdminSimulationService } from './admin-simulation.service';
import { AdminStreamingService } from './admin-streaming.service';
import { CreateTestUsersDto } from './dtos/create-test-users.dto';
import { SimulateViewerDto } from './dtos/simulate-viewer.dto';
import { SimulateChatDto } from './dtos/simulate-chat.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { StartLoopStreamDto } from './dtos/start-loop-stream.dto';
import { AdminService } from './admin.service';
import { BanStreamDto } from './dtos/ban-stream.dto';

@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private adminService: AdminService,
    private adminUsersService: AdminUsersService,
    private adminSimulationService: AdminSimulationService,
    private adminStreamingService: AdminStreamingService,
  ) {}

  @Post('users/bulk')
  createTestUsers(@Body() dto: CreateTestUsersDto) {
    return this.adminUsersService.createTestUsers(dto.count);
  }

  @Get('users')
  listTestUsers() {
    return this.adminUsersService.listTestUsers();
  }

  @Delete('users')
  deleteTestUsers(@Body() dto: { ids: string[] }) {
    return this.adminUsersService.deleteTestUsers(dto.ids);
  }

  @Get('streams')
  getAllStreams() {
    return this.adminStreamingService.getStreams();
  }

  @Post('streams/:id/ban')
  banStream(@Param('id') id: string, @Body() dto: BanStreamDto) {
    return this.adminService.banStream(id, dto.reason);
  }

  @Delete('streams/:id/ban')
  unbanStream(@Param('id') id: string) {
    return this.adminService.unbanStream(id);
  }

  @Post('streams/:id/simulate-viewers')
  simulateViewers(@Param('id') id: string, @Body() dto: SimulateViewerDto) {
    return this.adminSimulationService.setSimulatedViewerCount(id, dto.count);
  }

  @Post('streams/:id/simulate-chat')
  simulateChat(@Param('id') id: string, @Body() dto: SimulateChatDto) {
    return this.adminSimulationService.generateChatMessages(id, dto.count);
  }

  @Post('videos')
  @UseInterceptors(FileInterceptor('file'))
  uploadVideo(
    @Body('name') name: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.adminStreamingService.uploadVideo(
      name || file.originalname,
      file,
    );
  }

  @Get('videos')
  listVideos() {
    return this.adminStreamingService.listVideos();
  }

  @Post('videos/:id/start-stream')
  startStream(@Param('id') id: string, @Body() dto: StartLoopStreamDto) {
    return this.adminStreamingService.startLoopStream(
      id,
      dto.targetStreamId,
      dto.categoryId,
    );
  }

  @Post('streams/:id/stop-debug-stream')
  stopStream(@Param('id') id: string) {
    this.adminStreamingService.stopStream(id);
  }
}
