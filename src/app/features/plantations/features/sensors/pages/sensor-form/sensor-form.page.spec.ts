import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SensorFormPage } from './sensor-form.page';

describe('SensorFormPage', () => {
  let component: SensorFormPage;
  let fixture: ComponentFixture<SensorFormPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SensorFormPage],
    }).compileComponents();

    fixture = TestBed.createComponent(SensorFormPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
