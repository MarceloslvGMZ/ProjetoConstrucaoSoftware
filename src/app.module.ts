import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AUTH_JWT_SECRET } from './auth/auth.constants';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { buildTypeOrmOptions } from './config/database.config';
import { AutenticacaoController } from './controllers/autenticacao.controller';
import { UsuarioController } from './controllers/usuario.controller';
import { UsuarioEntity } from './entities/usuario.entity';
import { AgendaModule } from './modules/agenda.module';
import { CalculoMateriaisModule } from './modules/calculo-materiais.module';
import { EstoqueModule } from './modules/estoque.module';
import { OrcamentoModule } from './modules/orcamento.module';
import { ProdutoModule } from './modules/produto.module';
import { UsuarioRepository } from './repositories/usuario.repository';
import { AutenticacaoService } from './services/autenticacao.service';
import { UsuarioService } from './services/usuario.service';

@Module({
  imports: [
    TypeOrmModule.forRoot(buildTypeOrmOptions()),
    TypeOrmModule.forFeature([UsuarioEntity]),
    JwtModule.register({
      secret: AUTH_JWT_SECRET,
    }),
    ProdutoModule,
    EstoqueModule,
    CalculoMateriaisModule,
    OrcamentoModule,
    AgendaModule,
  ],
  controllers: [AppController, UsuarioController, AutenticacaoController],
  providers: [
    AppService,
    UsuarioService,
    UsuarioRepository,
    AutenticacaoService,
    JwtAuthGuard,
    RolesGuard,
  ],
})
export class AppModule {}
