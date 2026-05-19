import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { provideRouter, Router } from '@angular/router';
import { vi } from 'vitest';

import { SignInPage } from './sign-in.page';
import { AuthService } from '../../../core/auth/auth.service';

describe('SignInPage', () => {
  let component: SignInPage;
  let fixture: ComponentFixture<SignInPage>;
  let authService: Pick<
    AuthService,
    'linkGoogleAccount' | 'resetPassword' | 'signIn' | 'signInWithGoogle'
  >;
  let router: Router;

  beforeEach(async () => {
    authService = {
      linkGoogleAccount: vi.fn().mockReturnValue(of(null)),
      resetPassword: vi.fn().mockReturnValue(of(void 0)),
      signIn: vi.fn().mockReturnValue(of(null)),
      signInWithGoogle: vi.fn().mockReturnValue(of(null)),
    };

    await TestBed.configureTestingModule({
      imports: [SignInPage],
      providers: [provideRouter([]), { provide: AuthService, useValue: authService }],
    }).compileComponents();

    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(SignInPage);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should sign in with email and password', () => {
    component.form.setValue({
      email: 'teste@fazenda.com',
      password: '12345678',
      remember: true,
    });

    component.onSubmit();

    expect(authService.signIn).toHaveBeenCalledWith({
      email: 'teste@fazenda.com',
      password: '12345678',
      remember: true,
    });
    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('should sign in with Google using the remember option', () => {
    component.form.patchValue({ remember: true });

    component.onGoogleSignIn();

    expect(authService.signInWithGoogle).toHaveBeenCalledWith(true);
    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('should show a translated Google error message', () => {
    vi.mocked(authService.signInWithGoogle).mockReturnValue(
      throwError(() => ({ code: 'auth/popup-blocked' })),
    );

    component.onGoogleSignIn();

    expect(component.errorMessage()).toBe('O navegador bloqueou a janela de login do Google.');
  });

  it('should prepare account linking when Google login finds an existing password account', () => {
    vi.mocked(authService.signInWithGoogle).mockReturnValue(
      throwError(() => ({
        code: 'auth/account-exists-with-different-credential',
        email: 'vinculo@fazenda.com',
        requiresPasswordLink: true,
        signInMethods: ['password'],
      })),
    );

    component.onGoogleSignIn();

    expect(component.pendingGoogleLinkEmail()).toBe('vinculo@fazenda.com');
    expect(component.form.get('email')?.value).toBe('vinculo@fazenda.com');
  });

  it('should link Google to an existing password account', () => {
    component.pendingGoogleLinkEmail.set('vinculo@fazenda.com');
    component.form.setValue({
      email: 'vinculo@fazenda.com',
      password: '12345678',
      remember: true,
    });

    component.onLinkGoogleAccount();

    expect(authService.linkGoogleAccount).toHaveBeenCalledWith(
      'vinculo@fazenda.com',
      '12345678',
      true,
    );
    expect(router.navigate).toHaveBeenCalledWith(['/dashboard']);
  });

  it('should explain when the email already uses another provider', () => {
    vi.mocked(authService.signInWithGoogle).mockReturnValue(
      throwError(() => ({
        code: 'auth/account-exists-with-different-credential',
        providerLabel: 'Google',
        requiresPasswordLink: false,
      })),
    );

    component.onGoogleSignIn();

    expect(component.errorMessage()).toContain('Google');
  });

  it('should send reset password e-mail with a valid address', () => {
    component.form.patchValue({ email: 'recuperar@fazenda.com' });

    component.onForgotPassword();

    expect(authService.resetPassword).toHaveBeenCalledWith('recuperar@fazenda.com');
    expect(component.infoMessage()).toContain('Enviamos um e-mail');
  });

  it('should show validation error when forgot password has invalid email', () => {
    component.form.patchValue({ email: 'email-invalido' });

    component.onForgotPassword();

    expect(authService.resetPassword).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBe('Informe um e-mail válido para redefinir sua senha.');
  });

  it('should scroll to the sign-in section when access panel is clicked', () => {
    const scrollIntoView = vi.fn();
    const getElementByIdSpy = vi.spyOn(document, 'getElementById').mockReturnValue({
      scrollIntoView,
    } as unknown as HTMLElement);

    component.scrollToLoginSection();

    expect(getElementByIdSpy).toHaveBeenCalledWith('sign-in-login-section');
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

    getElementByIdSpy.mockRestore();
  });
});
