import 'reflect-metadata';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import {
  BuscaSeletorQueryDto,
  SELETOR_LIMITE_MAXIMO,
  SELETOR_LIMITE_PADRAO,
  normalizarBuscaSeletor,
} from '../../../src/models/common/busca-seletor-query.dto';

describe('BuscaSeletorQueryDto', () => {
  const pipe = new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });

  const metadata = {
    type: 'query' as const,
    metatype: BuscaSeletorQueryDto,
    data: '',
  };

  it('aceita objeto vazio e normaliza para busca undefined e limit 20', async () => {
    const dto = (await pipe.transform({}, metadata)) as BuscaSeletorQueryDto;

    expect(normalizarBuscaSeletor(dto)).toEqual({
      busca: undefined,
      limit: SELETOR_LIMITE_PADRAO,
    });
    expect(SELETOR_LIMITE_PADRAO).toBe(20);
    expect(SELETOR_LIMITE_MAXIMO).toBe(100);
  });

  it('aceita busca apenas com espaços e normaliza para undefined', async () => {
    const dto = (await pipe.transform(
      { busca: '   ' },
      metadata,
    )) as BuscaSeletorQueryDto;

    expect(normalizarBuscaSeletor(dto)).toEqual({
      busca: undefined,
      limit: 20,
    });
  });

  it('faz trim em busca e transforma limit string em number', async () => {
    const dto = (await pipe.transform(
      { busca: '  pvc branco  ', limit: '35' },
      metadata,
    )) as BuscaSeletorQueryDto;

    expect(dto.limit).toBe(35);
    expect(normalizarBuscaSeletor(dto)).toEqual({
      busca: 'pvc branco',
      limit: 35,
    });
  });

  it('faz clamp de limit em normalizarBuscaSeletor quando fora do intervalo', () => {
    expect(normalizarBuscaSeletor()).toEqual({
      busca: undefined,
      limit: 20,
    });
    expect(normalizarBuscaSeletor({ limit: 0 })).toEqual({
      busca: undefined,
      limit: 1,
    });
    expect(normalizarBuscaSeletor({ limit: 250 })).toEqual({
      busca: undefined,
      limit: 100,
    });
  });

  it.each([
    { descricao: 'limit menor que 1', payload: { limit: '0' } },
    { descricao: 'limit maior que 100', payload: { limit: '101' } },
    { descricao: 'limit não numérico', payload: { limit: 'abc' } },
    { descricao: 'parâmetro desconhecido', payload: { extra: 'x' } },
  ])('rejeita $descricao via ValidationPipe', async ({ payload }) => {
    await expect(pipe.transform(payload, metadata)).rejects.toThrow(
      BadRequestException,
    );
  });
});
