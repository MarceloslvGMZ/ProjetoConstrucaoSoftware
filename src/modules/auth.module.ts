import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AUTH_JWT_SECRET } from '../auth/auth.constants';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { AutenticacaoController } from '../controllers/autenticacao.controller';
import { UsuarioController } from '../controllers/usuario.controller';
import { UsuarioEntity } from '../entities/usuario.entity';
import { UsuarioRepository } from '../repositories/usuario.repository';
import { AutenticacaoService } from '../services/autenticacao.service';
import { UsuarioService } from '../services/usuario.service';

/**
 * Módulo global de autenticação/autorização.
 * Expõe JwtService + UsuarioRepository para JwtAuthGuard em todos os módulos.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([UsuarioEntity]),
    JwtModule.register({
      secret: AUTH_JWT_SECRET,
    }),
  ],
  controllers: [AutenticacaoController, UsuarioController],
  providers: [
    UsuarioRepository,
    UsuarioService,
    AutenticacaoService,
    JwtAuthGuard,
    RolesGuard,
  ],
  exports: [
    JwtModule,
    UsuarioRepository,
    UsuarioService,
    JwtAuthGuard,
    RolesGuard,
  ],
})
export class AuthModule {}
