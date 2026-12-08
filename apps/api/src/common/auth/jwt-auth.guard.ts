import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { verifyRequestSession } from './session.util';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    req.user = verifyRequestSession(req);
    return true;
  }
}