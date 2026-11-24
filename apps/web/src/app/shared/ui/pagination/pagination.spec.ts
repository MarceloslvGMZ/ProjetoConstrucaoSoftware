import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Pagination } from './pagination';

describe('Pagination', () => {
  let fixture: ComponentFixture<Pagination>;
  let component: Pagination;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Pagination],
    }).compileComponents();

    fixture = TestBed.createComponent(Pagination);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('totalItems', 25);
    fixture.componentRef.setInput('pageSize', 10);
    fixture.detectChanges();
  });

  it('deve calcular total de páginas na apresentação local', () => {
    expect(component.totalPages()).toBe(3);
    expect(component.label()).toContain('1–10 de 25');
  });

  it('deve avançar e voltar páginas sem inventar paginação de servidor', () => {
    component.proxima();
    expect(component.page()).toBe(2);
    component.anterior();
    expect(component.page()).toBe(1);
  });
});
