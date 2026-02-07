import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    // If a bearer token is present, defer to JWT guard and skip API key
    const authHeader = context.switchToHttp().getRequest().headers['authorization'] as string | undefined;
    if (authHeader?.toLowerCase().startsWith('bearer ')) {
      return true;
    }

    const requiredKey = this.configService.get<string>('API_KEY');
    if (!requiredKey) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const provided = request.headers['x-api-key'];
    if (provided !== requiredKey) {
      throw new UnauthorizedException('Invalid API key');
    }

    return true;
  }
}
