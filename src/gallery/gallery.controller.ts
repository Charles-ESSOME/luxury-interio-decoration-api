import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { GalleryService } from './gallery.service';
import { GalleryItem } from './schemas/gallery.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { UserRole } from '../users/schemas/user.schema';

@Controller('gallery')
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

  @Get()
  async getGallery(): Promise<GalleryItem[]> {
    return this.galleryService.findAll(true);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async getGalleryAdmin(): Promise<GalleryItem[]> {
    return this.galleryService.findAll(false);
  }

  @Get(':id')
  async getOne(@Param('id') id: string): Promise<GalleryItem | null> {
    return this.galleryService.findById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async createItem(@Body() createData: any): Promise<GalleryItem> {
    return this.galleryService.create(createData);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async updateItem(@Param('id') id: string, @Body() updateData: any): Promise<GalleryItem | null> {
    return this.galleryService.update(id, updateData);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  async deleteItem(@Param('id') id: string): Promise<any> {
    return this.galleryService.delete(id);
  }
}
