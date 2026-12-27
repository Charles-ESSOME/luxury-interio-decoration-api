import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { BlogService } from './blog.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { Permission } from '../common/permissions';
import { ApiTags, ApiOperation } from '@nestjs/swagger';

@ApiTags('Blog')
@Controller('blog')
export class BlogController {
  constructor(private readonly blogService: BlogService) {}

  @Get()
  @ApiOperation({ summary: 'Récupérer tous les articles (Public)' })
  async findAll() {
    return this.blogService.findAll(true);
  }

  @Get('admin/all')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  @ApiOperation({ summary: '[Admin] Récupérer tous les articles (y compris inactifs)' })
  async findAllAdmin() {
    return this.blogService.findAll(false);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Détail d\'un article par slug' })
  async findOne(@Param('slug') slug: string) {
    return this.blogService.findBySlug(slug);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  @ApiOperation({ summary: '[Admin] Créer un article' })
  async create(@Body() data: any) {
    return this.blogService.create(data);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  @ApiOperation({ summary: '[Admin] Modifier un article' })
  async update(@Param('id') id: string, @Body() data: any) {
    return this.blogService.update(id, data);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermission(Permission.CONTENT_MANAGE)
  @ApiOperation({ summary: '[Admin] Supprimer un article' })
  async remove(@Param('id') id: string) {
    return this.blogService.remove(id);
  }
}
