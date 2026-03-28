import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { RateLimit } from '../../common/decorators/rate-limit.decorator';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { GoogleLoginDto, LoginDto } from './dto/login.dto';
import { VerifyEmailDto, RefreshTokenDto } from './dto/verify.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/forgot.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @RateLimit({ limit: 5, windowMs: 10 * 60 * 1000, keyPrefix: 'auth:register' })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a new user and send verification link' })
  @ApiOkResponse({ schema: { example: { message: 'Registered. Check your email to verify.' } } })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('verify')
  @RateLimit({ limit: 20, windowMs: 10 * 60 * 1000, keyPrefix: 'auth:verify' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify a user email with token' })
  @ApiOkResponse({ schema: { example: { message: 'Email verified. You can now log in.' } } })
  verify(@Body() dto: VerifyEmailDto) {
    return this.authService.verify(dto);
  }

  @Public()
  @Post('login')
  @RateLimit({ limit: 8, windowMs: 10 * 60 * 1000, keyPrefix: 'auth:login' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login and receive a JWT access token' })
  @ApiOkResponse({ schema: { example: { accessToken: 'jwt-token' } } })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('google')
  @RateLimit({ limit: 10, windowMs: 10 * 60 * 1000, keyPrefix: 'auth:google' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login or register with Google' })
  @ApiOkResponse({ schema: { example: { accessToken: 'jwt-token', refreshToken: 'refresh-token' } } })
  google(@Body() dto: GoogleLoginDto) {
    return this.authService.loginWithGoogle(dto);
  }

  @Public()
  @Post('refresh')
  @RateLimit({ limit: 30, windowMs: 5 * 60 * 1000, keyPrefix: 'auth:refresh' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh JWT using a refresh token' })
  @ApiOkResponse({ schema: { example: { accessToken: 'jwt-token', refreshToken: 'new-refresh-token' } } })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refresh(dto);
  }

  @Public()
  @Post('forgot-password')
  @RateLimit({ limit: 3, windowMs: 15 * 60 * 1000, keyPrefix: 'auth:forgot-password' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send password reset email' })
  @ApiOkResponse({ schema: { example: { message: 'If the email exists, a reset link was sent.' } } })
  forgot(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Post('reset-password')
  @RateLimit({ limit: 5, windowMs: 10 * 60 * 1000, keyPrefix: 'auth:reset-password' })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using token' })
  @ApiOkResponse({ schema: { example: { message: 'Password updated. You can now log in.' } } })
  reset(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }
}
