import { Controller, Get, Post, Patch, Delete, Param, Body, UseGuards } from '@nestjs/common';
import { GalleryService } from './gallery.service';
import { GalleryItem } from './schemas/gallery.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { Permission } from '../common/permissions';

@Controller('gallery')
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

  @Get()
  async getGallery(): Promise<GalleryItem[]> {
    return this.galleryService.findAll(true);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  async getGalleryAdmin(): Promise<GalleryItem[]> {
    return this.galleryService.findAll(false);
  }

  @Get(':id')
  async getOne(@Param('id') id: string): Promise<GalleryItem | null> {
    return this.galleryService.findById(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  async createItem(@Body() createData: any): Promise<GalleryItem> {
    return this.galleryService.create(createData);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  async updateItem(@Param('id') id: string, @Body() updateData: any): Promise<GalleryItem | null> {
    return this.galleryService.update(id, updateData);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  async deleteItem(@Param('id') id: string): Promise<any> {
    return this.galleryService.delete(id);
  }
}
