import {
    Controller,
    Post,
    Get,
    Body,
    UseGuards,
    Req,
    HttpCode,
    HttpStatus,
    Res,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
    ApiTags,
    ApiOperation,
    ApiResponse,
    ApiBearerAuth,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto, LoginDto, RefreshDto, ForgotPasswordDto, ResetPasswordDto, ChangePasswordDto } from './dto/auth.dto';
import { GoogleStartGuard } from '../common/guards/google-start.guard';
import { cleanReferralCode } from '../referrals/referral-code.util';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ConfigService } from '@nestjs/config';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
    constructor(
        private authService: AuthService,
        private config: ConfigService,
    ) { }

    @Post('register')
    @ApiOperation({ summary: "Inscription d'un nouvel utilisateur" })
    @ApiResponse({ status: 201, description: 'Utilisateur créé, tokens retournés' })
    @ApiResponse({ status: 409, description: 'Email déjà utilisé' })
    register(@Body() dto: RegisterDto) {
        return this.authService.register(dto);
    }

    @Post('login')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Connexion email / mot de passe' })
    @ApiResponse({ status: 200, description: 'Connexion réussie, tokens retournés' })
    @ApiResponse({ status: 401, description: 'Identifiants invalides' })
    login(@Body() dto: LoginDto) {
        return this.authService.login(dto);
    }

    @Post('refresh')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Renouveler le token d\'accès via le refresh token' })
    refresh(@Body() dto: RefreshDto) {
        return this.authService.refresh(dto.refreshToken);
    }

    @Post('forgot-password')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Demander un lien de réinitialisation de mot de passe' })
    forgotPassword(@Body() dto: ForgotPasswordDto) {
        return this.authService.forgotPassword(dto.email);
    }

    @Post('reset-password')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Réinitialiser le mot de passe via un jeton' })
    resetPassword(@Body() dto: ResetPasswordDto) {
        return this.authService.resetPassword(dto.token, dto.password);
    }

    @Post('change-password')
    @HttpCode(HttpStatus.OK)
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: 'Changer son mot de passe et fermer les autres sessions' })
    changePassword(@CurrentUser() user: any, @Body() dto: ChangePasswordDto) {
        return this.authService.changePassword(user._id.toString(), dto.currentPassword, dto.newPassword);
    }

    @Get('me')
    @UseGuards(JwtAuthGuard)
    @ApiBearerAuth('access-token')
    @ApiOperation({ summary: 'Récupérer le profil de l\'utilisateur connecté' })
    getMe(@CurrentUser() user: any) {
        return this.authService.getProfile(user._id.toString());
    }

    // ── Google OAuth ─────────────────────────────────────────────────────────────
    @Get('google')
    @UseGuards(GoogleStartGuard)
    @ApiOperation({ summary: 'Redirection vers Google OAuth' })
    googleAuth() {
        // Passport redirige vers Google — pas de corps de réponse ici
    }

    @Get('google/callback')
    @UseGuards(AuthGuard('google'))
    @ApiOperation({ summary: 'Callback Google OAuth — retourne les tokens JWT' })
    async googleCallback(@Req() req: any, @Res() res: Response) {
        const tokens = await this.authService.loginWithGoogle(req.user, cleanReferralCode(req.query?.state));
        // Redirection vers le frontend avec les tokens dans l'URL (ou cookie)
        const frontendUrl = this.config.get<string>(
            'FRONTEND_URL',
            'http://localhost:4200',
        );
        const params = new URLSearchParams({
            access_token: tokens.accessToken,
            refresh_token: tokens.refreshToken,
        });
        res.redirect(`${frontendUrl}/auth/callback?${params.toString()}`);
    }
}
