import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SensorListPage } from './sensor-list.page';

describe('SensorListPage', () => {
  let component: SensorListPage;
  let fixture: ComponentFixture<SensorListPage>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SensorListPage],
    }).compileComponents();

    fixture = TestBed.createComponent(SensorListPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
