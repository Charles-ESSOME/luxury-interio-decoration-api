import { Controller, Get, Patch, Param, Body, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UserRole } from './schemas/user.schema';

@ApiTags('users')
@Controller('users')
// @ApiBearerAuth('access-token')
// @UseGuards(JwtAuthGuard, RolesGuard)
// @Roles(UserRole.ADMIN)
export class UsersController {
    constructor(private readonly usersService: UsersService) { }

    @Get()
    @ApiOperation({ summary: '[Admin] Liste des utilisateurs' })
    findAll(
        @Query('page') page = 1,
        @Query('limit') limit = 20,
    ) {
        return this.usersService.findAll(+page, +limit);
    }

    @Get(':id')
    @ApiOperation({ summary: '[Admin] Détail d\'un utilisateur' })
    findOne(@Param('id') id: string) {
        return this.usersService.findById(id);
    }

    @Patch(':id/role')
    @ApiOperation({ summary: '[Admin] Changer le rôle d\'un utilisateur' })
    updateRole(@Param('id') id: string, @Body('role') role: UserRole) {
        return this.usersService.updateRole(id, role);
    }

    @Patch(':id/toggle-active')
    @ApiOperation({ summary: '[Admin] Activer/désactiver un utilisateur' })
    toggleActive(@Param('id') id: string) {
        return this.usersService.toggleActive(id);
    }
}
