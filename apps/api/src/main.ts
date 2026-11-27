import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const webOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:4200')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: webOrigins,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('ForrOS API')
    .setDescription(
      'Documentação da API do sistema ForrOS. CU01 – Manter Usuário · CU02 – Autenticar Usuário · CU03 – Manter Produto · CU04 – Manter Estoque · CU05 – Cálculo de Materiais · CU06 – Emitir Orçamento · CU07 – Manter Agenda.',
    )
    .setVersion('1.3')
    .addBearerAuth()
    .addTag('autenticacao', 'CU02 – Autenticar Usuário')
    .addTag('usuarios', 'CU01 – Manter Usuário')
    .addTag('produtos', 'CU03 – Manter Produto')
    .addTag('estoque', 'CU04 – Manter Estoque')
    .addTag('calculos-materiais', 'CU05 – Cálculo de Materiais')
    .addTag('orcamentos', 'CU06 – Emitir Orçamento')
    .addTag('agenda', 'CU07 – Manter Agenda')
    .addTag('indicadores', 'Visão geral – métricas consolidadas')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  const openRouterOn = !!(process.env.OPENROUTER_API_KEY ?? '').trim();
  console.log(
    `OpenRouter: ${openRouterOn ? 'habilitado' : 'desabilitado (heurístico local)'}`,
  );
}
void bootstrap();
