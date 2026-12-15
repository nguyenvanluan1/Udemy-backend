import {
  Controller,
  Get,
  Put,
  Post,
  UseGuards,
  Request,
  Body,
  Query,
} from '@nestjs/common';

import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

import { UpdateProfileDto } from './dto/update-profile.dto';
import { PaginationDto } from './dto/pagination.dto';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // GET /users/profile
  @Get('profile')
  getProfile(@Request() req: any) {
    return this.usersService.getProfile(req.user.maNguoiDung);
  }

  // PUT /users/profile
  @Put('profile')
  updateProfile(@Request() req: any, @Body() dto: UpdateProfileDto) {
    return this.usersService.updateProfile(req.user.maNguoiDung, dto);
  }

  // GET /users?page=1&limit=10
  @Get()
  @Roles('Admin')
  getAllUsers(@Query() query: PaginationDto) {
    return this.usersService.getAllUsers(query);
  }
  @Post('become-instructor')
  becomeInstructor(@Request() req: any) {
    return this.usersService.becomeInstructor(req.user.maNguoiDung);
  }
}
