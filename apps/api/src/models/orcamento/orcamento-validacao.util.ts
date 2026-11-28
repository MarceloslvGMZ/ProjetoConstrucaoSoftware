import {
  ValidationOptions,
  registerDecorator,
} from 'class-validator';

const TELEFONE_CARACTERES_VALIDOS = /^[\d\s()+-]+$/;
const DOCUMENTO_CARACTERES_VALIDOS = /^[\d.\-/\s]+$/;

/**
 * Valida formato de telefone brasileiro (DDD + 8 ou 9 dígitos, com ou sem +55).
 * Rejeita letras, caracteres inválidos e sequências de dígitos repetidos.
 */
export function validarTelefoneBr(valor: string): boolean {
  const texto = valor?.trim();
  if (!texto || !TELEFONE_CARACTERES_VALIDOS.test(texto)) {
    return false;
  }

  let digitos = texto.replace(/\D/g, '');
  if (texto.startsWith('+') && digitos.startsWith('55') && (digitos.length === 12 || digitos.length === 13)) {
    digitos = digitos.slice(2);
  }

  if (digitos.length !== 10 && digitos.length !== 11) {
    return false;
  }

  if (/^(\d)\1+$/.test(digitos)) {
    return false;
  }

  const ddd = Number(digitos.slice(0, 2));
  if (ddd < 11 || ddd > 99) {
    return false;
  }

  if (digitos.length === 11 && digitos[2] !== '9') {
    return false;
  }

  return true;
}

function validarDigitosCpf(cpf: string): boolean {
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) {
    return false;
  }

  let soma = 0;
  for (let i = 0; i < 9; i++) {
    soma += Number(cpf[i]) * (10 - i);
  }
  let resto = (soma * 10) % 11;
  const dv1 = resto === 10 ? 0 : resto;
  if (dv1 !== Number(cpf[9])) {
    return false;
  }

  soma = 0;
  for (let i = 0; i < 10; i++) {
    soma += Number(cpf[i]) * (11 - i);
  }
  resto = (soma * 10) % 11;
  const dv2 = resto === 10 ? 0 : resto;
  return dv2 === Number(cpf[10]);
}

function validarDigitosCnpj(cnpj: string): boolean {
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) {
    return false;
  }

  const pesos1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const pesos2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  const calcDv = (base: string, pesos: number[]): number => {
    const soma = pesos.reduce(
      (acc, peso, idx) => acc + Number(base[idx]) * peso,
      0,
    );
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };

  const dv1 = calcDv(cnpj, pesos1);
  if (dv1 !== Number(cnpj[12])) {
    return false;
  }
  const dv2 = calcDv(cnpj, pesos2);
  return dv2 === Number(cnpj[13]);
}

/**
 * Valida formato e dígitos verificadores de CPF (11 dígitos) ou CNPJ (14 dígitos).
 * Rejeita letras, caracteres inválidos e sequências repetidas.
 */
export function validarCpfCnpj(valor: string): boolean {
  const texto = valor?.trim();
  if (!texto || !DOCUMENTO_CARACTERES_VALIDOS.test(texto)) {
    return false;
  }

  const digitos = texto.replace(/\D/g, '');
  if (digitos.length === 11) {
    return validarDigitosCpf(digitos);
  }
  if (digitos.length === 14) {
    return validarDigitosCnpj(digitos);
  }
  return false;
}

export function IsTelefoneBr(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isTelefoneBr',
      target: object.constructor,
      propertyName,
      options: {
        message:
          'Telefone inválido. Informe com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown): boolean {
          return typeof value === 'string' && validarTelefoneBr(value);
        },
      },
    });
  };
}

export function IsTelefoneBrOpcional(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isTelefoneBrOpcional',
      target: object.constructor,
      propertyName,
      options: {
        message:
          'Telefone inválido. Informe com DDD no formato (XX) XXXXX-XXXX ou (XX) XXXX-XXXX',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown): boolean {
          if (value === undefined || value === null) {
            return true;
          }
          if (typeof value !== 'string') {
            return false;
          }
          if (value.trim() === '') {
            return true;
          }
          return validarTelefoneBr(value);
        },
      },
    });
  };
}

export function IsCpfCnpjOpcional(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isCpfCnpjOpcional',
      target: object.constructor,
      propertyName,
      options: {
        message:
          'CPF/CNPJ inválido. Informe um CPF (000.000.000-00) ou CNPJ (00.000.000/0000-00) válido',
        ...validationOptions,
      },
      validator: {
        validate(value: unknown): boolean {
          if (value === undefined || value === null) {
            return true;
          }
          if (typeof value !== 'string') {
            return false;
          }
          if (value.trim() === '') {
            return true;
          }
          return validarCpfCnpj(value);
        },
      },
    });
  };
}
