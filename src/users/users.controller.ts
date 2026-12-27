import { Controller, Get, Patch, Post, Param, Body, Query, UseGuards, Req, UseInterceptors, UploadedFile, BadRequestException, Header, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { extname } from 'path';

import { UsersService } from './users.service';
import { UsersAdminService } from './users-admin.service';
import type { UserDocument } from './schemas/user.schema';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermission } from '../common/decorators/permissions.decorator';
import { Permission } from '../common/permissions';
import { AdminUpdateUserDto, CreateUserDto, ListUsersQueryDto, UpdateRoleDto, UpdateStatusDto, UserFilterDto } from './dto/admin-user.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';

@ApiTags('users')
@Controller('users')
export class UsersController {
    constructor(
        private readonly usersService: UsersService,
        private readonly usersAdminService: UsersAdminService,
    ) { }

    @Patch('me')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Mettre à jour son propre profil' })
    async updateMyProfile(@Req() req: any, @Body() updateProfileDto: UpdateProfileDto) {
        return this.usersService.updateProfile(req.user._id, updateProfileDto);
    }

    @Post('me/avatar')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Uploader un avatar' })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
      schema: {
        type: 'object',
        properties: {
          file: {
            type: 'string',
            format: 'binary',
          },
        },
      },
    })
    @UseInterceptors(FileInterceptor('file', {
        storage: diskStorage({
            destination: './uploads', // Ensure this root directory exists
            filename: (req, file, cb) => {
                const uniqueSuffix = uuidv4();
                const ext = extname(file.originalname);
                cb(null, `${uniqueSuffix}${ext}`);
            }
        }),
        fileFilter: (req, file, cb) => {
            if (!file.mimetype.match(/\/(jpg|jpeg|png|gif)$/)) {
                return cb(new BadRequestException('Only image files are allowed!'), false);
            }
            cb(null, true);
        },
        limits: {
            fileSize: 5 * 1024 * 1024 // 5MB limit
        }
    }))
    async uploadAvatar(@Req() req: any, @UploadedFile() file: Express.Multer.File) {
        if (!file) throw new BadRequestException('File is missing');
        // Build the URL to our static serve route
        const protocol = req.protocol;
        const host = req.get('Host'); // includes port usually
        const fileUrl = `${protocol}://${host}/uploads/${file.filename}`;
        
        // Actually update user in DB
        return this.usersService.updateProfile(req.user._id, { avatar: fileUrl });
    }

    // ── Administration des comptes ───────────────────────────────────────────────
    @Get()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_VIEW)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Liste des utilisateurs' })
    list(@CurrentUser() actor: UserDocument, @Query() query: ListUsersQueryDto) {
        const { page, limit, ...filter } = query;
        return this.usersAdminService.list(actor, filter, page, limit);
    }

    @Get('stats')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_VIEW)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Indicateurs sur les comptes' })
    stats(@CurrentUser() actor: UserDocument) {
        return this.usersAdminService.stats(actor);
    }

    @Get('export')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_MANAGE)
    @ApiBearerAuth()
    @Header('Content-Type', 'text/csv; charset=utf-8')
    @Header('Content-Disposition', 'attachment; filename="utilisateurs.csv"')
    @ApiOperation({ summary: '[Admin] Export CSV des utilisateurs' })
    exportCsv(@CurrentUser() actor: UserDocument, @Query() filter: UserFilterDto) {
        return this.usersAdminService.exportCsv(actor, filter);
    }

    @Post()
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: "[Admin] Créer un compte et inviter son titulaire à choisir un mot de passe" })
    create(@CurrentUser() actor: UserDocument, @Body() dto: CreateUserDto) {
        return this.usersAdminService.create(actor, dto);
    }

    @Get(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_VIEW)
    @ApiBearerAuth()
    @ApiOperation({ summary: "[Admin] Fiche d'un utilisateur : compte, achats et activité" })
    detail(@CurrentUser() actor: UserDocument, @Param('id') id: string) {
        return this.usersAdminService.detail(actor, id);
    }

    @Patch(':id')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: "[Admin] Modifier les coordonnées et les notes internes d'un utilisateur" })
    update(@CurrentUser() actor: UserDocument, @Param('id') id: string, @Body() dto: AdminUpdateUserDto) {
        return this.usersAdminService.update(actor, id, dto);
    }

    @Patch(':id/role')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.TEAM_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: "[Admin] Changer le rôle d'un utilisateur" })
    updateRole(@CurrentUser() actor: UserDocument, @Param('id') id: string, @Body() dto: UpdateRoleDto) {
        return this.usersAdminService.updateRole(actor, id, dto.role);
    }

    @Patch(':id/status')
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Suspendre ou réactiver un utilisateur' })
    updateStatus(@CurrentUser() actor: UserDocument, @Param('id') id: string, @Body() dto: UpdateStatusDto) {
        return this.usersAdminService.updateStatus(actor, id, dto.isActive, dto.reason);
    }

    @Post(':id/revoke-sessions')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Déconnecter un utilisateur de tous ses appareils' })
    revokeSessions(@CurrentUser() actor: UserDocument, @Param('id') id: string) {
        return this.usersAdminService.revokeSessions(actor, id);
    }

    @Post(':id/access-link')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard, PermissionsGuard)
    @RequirePermission(Permission.USERS_MANAGE)
    @ApiBearerAuth()
    @ApiOperation({ summary: '[Admin] Renvoyer une invitation ou un lien de réinitialisation' })
    sendAccessLink(@CurrentUser() actor: UserDocument, @Param('id') id: string) {
        return this.usersAdminService.sendAccessLink(actor, id);
    }
}
