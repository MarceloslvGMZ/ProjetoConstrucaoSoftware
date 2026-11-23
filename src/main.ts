import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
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
      'Documentação da API do sistema ForrOS. CU01 – Manter Usuário · CU02 – Autenticar Usuário · CU03 – Manter Produto · CU04 – Manter Estoque · CU06 – Emitir Orçamento · CU07 – Manter Agenda.',
    )
    .setVersion('1.2')
    .addBearerAuth()
    .addTag('autenticacao', 'CU02 – Autenticar Usuário')
    .addTag('usuarios', 'CU01 – Manter Usuário')
    .addTag('produtos', 'CU03 – Manter Produto')
    .addTag('estoque', 'CU04 – Manter Estoque')
    .addTag('orcamentos', 'CU06 – Emitir Orçamento')
    .addTag('agenda', 'CU07 – Manter Agenda')
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`Aplicação: http://localhost:${port}`);
  console.log(`Swagger:   http://localhost:${port}/api`);
}
void bootstrap();
