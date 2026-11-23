import { Injectable } from '@nestjs/common';
import { CalculoMateriais } from '../models/calculo-materiais/calculo-materiais.model';

/**
 * Persistência in-memory dos cálculos de materiais (CU05).
 */
@Injectable()
export class CalculoMateriaisRepository {
  private readonly calculos: CalculoMateriais[] = [];

  create(calculo: CalculoMateriais): Promise<CalculoMateriais> {
    this.calculos.push(calculo);
    return Promise.resolve(calculo);
  }

  update(calculo: CalculoMateriais): Promise<CalculoMateriais> {
    const index = this.calculos.findIndex((c) => c.id === calculo.id);
    if (index === -1) {
      return Promise.reject(
        new Error(`Cálculo de materiais '${calculo.id}' não encontrado`),
      );
    }
    this.calculos[index] = calculo;
    return Promise.resolve(calculo);
  }

  findById(id: string): Promise<CalculoMateriais | undefined> {
    return Promise.resolve(this.calculos.find((c) => c.id === id));
  }

  findAll(): Promise<CalculoMateriais[]> {
    return Promise.resolve(
      [...this.calculos].sort(
        (a, b) => b.dataCalculo.getTime() - a.dataCalculo.getTime(),
      ),
    );
  }
}
