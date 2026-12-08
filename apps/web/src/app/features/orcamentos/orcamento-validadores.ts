import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

const TELEFONE_CARACTERES_VALIDOS = /^[\d\s()+-]+$/;
const DOCUMENTO_CARACTERES_VALIDOS = /^[\d.\-/\s]+$/;

export function validarTelefoneBr(valor: string): boolean {
  const texto = valor?.trim();
  if (!texto || !TELEFONE_CARACTERES_VALIDOS.test(texto)) {
    return false;
  }

  let digitos = texto.replace(/\D/g, '');
  if (
    texto.startsWith('+') &&
    digitos.startsWith('55') &&
    (digitos.length === 12 || digitos.length === 13)
  ) {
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

export const telefoneBrValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const valor = String(control.value ?? '').trim();
  if (!valor) {
    return null;
  }
  return validarTelefoneBr(valor) ? null : { telefoneInvalido: true };
};

export const cpfCnpjOpcionalValidator: ValidatorFn = (
  control: AbstractControl,
): ValidationErrors | null => {
  const valor = String(control.value ?? '').trim();
  if (!valor) {
    return null;
  }
  return validarCpfCnpj(valor) ? null : { cpfCnpjInvalido: true };
};

export function formatarTelefone(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 11);
  if (digitos.length <= 2) {
    return digitos;
  }
  if (digitos.length <= 6) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2)}`;
  }
  if (digitos.length <= 10) {
    return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 6)}-${digitos.slice(6)}`;
  }
  return `(${digitos.slice(0, 2)}) ${digitos.slice(2, 7)}-${digitos.slice(7)}`;
}

export function formatarCpfCnpj(valor: string): string {
  const digitos = valor.replace(/\D/g, '').slice(0, 14);
  if (digitos.length <= 11) {
    if (digitos.length <= 3) return digitos;
    if (digitos.length <= 6) return `${digitos.slice(0, 3)}.${digitos.slice(3)}`;
    if (digitos.length <= 9) {
      return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6)}`;
    }
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
  }
  if (digitos.length <= 12) {
    return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8)}`;
  }
  return `${digitos.slice(0, 2)}.${digitos.slice(2, 5)}.${digitos.slice(5, 8)}/${digitos.slice(8, 12)}-${digitos.slice(12)}`;
}

const RETORNO_CALCULO_KEY = 'forros_retorno_calculo';
const RETORNO_CALCULO_TTL_MS = 30 * 60 * 1000;

export interface RetornoCalculoContexto {
  origem: 'orcamento' | 'agendamento';
  orcamentoId?: string;
  agendamentoId?: string;
  rascunhoForm?: Record<string, unknown>;
  criadoEm: number;
}

export function salvarRetornoCalculo(ctx: RetornoCalculoContexto): void {
  try {
    sessionStorage.setItem(RETORNO_CALCULO_KEY, JSON.stringify(ctx));
  } catch {
    // Ignora falhas de armazenamento (ex.: modo privado restrito)
  }
}

export function lerRetornoCalculo(): RetornoCalculoContexto | null {
  try {
    const raw = sessionStorage.getItem(RETORNO_CALCULO_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RetornoCalculoContexto;
    if (!parsed?.origem || typeof parsed.criadoEm !== 'number') {
      limparRetornoCalculo();
      return null;
    }
    if (Date.now() - parsed.criadoEm > RETORNO_CALCULO_TTL_MS) {
      limparRetornoCalculo();
      return null;
    }
    return parsed;
  } catch {
    limparRetornoCalculo();
    return null;
  }
}

export function limparRetornoCalculo(): void {
  try {
    sessionStorage.removeItem(RETORNO_CALCULO_KEY);
  } catch {
    // Ignora falhas de armazenamento
  }
}
