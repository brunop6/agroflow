import { CommonModule, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-sign-in.page',
  imports: [CommonModule, NgOptimizedImage, RouterLink, ReactiveFormsModule],
  templateUrl: './sign-in.page.html',
  styleUrl: './sign-in.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignInPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  form: FormGroup;
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  infoMessage = signal<string | null>(null);
  pendingGoogleLinkEmail = signal<string | null>(null);

  constructor() {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(8)]],
      remember: [false],
    });
  }

  scrollToLoginSection(): void {
    const loginSection = document.getElementById('sign-in-login-section');
    if (!loginSection) {
      return;
    }

    loginSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.errorMessage.set('Por favor, preencha e-mail e senha corretamente.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);

    const { email, password, remember } = this.form.getRawValue();

    this.authService.signIn({ email, password, remember }).subscribe({
      next: () => {
        this.router.navigate(['/dashboard']);
      },
      error: (error) => {
        this.isLoading.set(false);
        const errorMap: { [key: string]: string } = {
          'auth/user-not-found': 'E-mail não encontrado.',
          'auth/wrong-password': 'Senha incorreta.',
          'auth/invalid-email': 'E-mail inválido.',
          'auth/user-disabled': 'Usuário desativado.',
        };
        this.errorMessage.set(errorMap[error.code] || 'Erro ao realizar login. Tente novamente.');
      },
    });
  }

  onGoogleSignIn(): void {
    const remember = this.form.get('remember')?.value === true;

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);

    this.authService.signInWithGoogle(remember).subscribe({
      next: () => {
        this.router.navigate(['/dashboard']);
      },
      error: (error) => {
        this.isLoading.set(false);
        if (
          error.code === 'auth/account-exists-with-different-credential' &&
          error.requiresPasswordLink
        ) {
          const email = error.email ?? this.form.get('email')?.value ?? '';
          this.form.patchValue({ email });
          this.pendingGoogleLinkEmail.set(email);
          this.errorMessage.set(
            'Este e-mail já possui acesso com senha. Informe a senha atual e clique em Vincular Google.',
          );
          return;
        }

        if (error.code === 'auth/account-exists-with-different-credential' && error.providerLabel) {
          this.errorMessage.set(
            `Este e-mail já usa outro método de acesso: ${error.providerLabel}. Entre com esse provedor primeiro e depois tente vincular o Google.`,
          );
          return;
        }

        const errorMap: { [key: string]: string } = {
          'auth/account-exists-with-different-credential':
            'Este e-mail já está vinculado a outro método de acesso.',
          'auth/missing-email':
            'Sua conta Google não retornou um e-mail válido para criação do acesso.',
          'auth/popup-blocked': 'O navegador bloqueou a janela de login do Google.',
          'auth/popup-closed-by-user':
            'A autenticação com Google foi cancelada antes da conclusão.',
          'auth/unauthorized-domain':
            'Este domínio não está autorizado no Firebase Authentication.',
        };
        this.errorMessage.set(
          errorMap[error.code] || 'Erro ao entrar com Google. Tente novamente.',
        );
      },
    });
  }

  onLinkGoogleAccount(): void {
    const { email, password, remember } = this.form.getRawValue();

    if (!email || !password) {
      this.errorMessage.set('Informe e-mail e senha para vincular sua conta Google.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.infoMessage.set(null);

    this.authService.linkGoogleAccount(email, password, remember).subscribe({
      next: () => {
        this.pendingGoogleLinkEmail.set(null);
        this.router.navigate(['/dashboard']);
      },
      error: (error) => {
        this.isLoading.set(false);
        const errorMap: { [key: string]: string } = {
          'auth/wrong-password': 'Senha incorreta. Não foi possível vincular a conta Google.',
          'auth/invalid-credential': 'Credenciais inválidas para concluir o vínculo da conta.',
          'auth/no-pending-google-link':
            'Inicie novamente o login com Google para concluir o vínculo.',
        };
        this.errorMessage.set(
          errorMap[error.code] || 'Erro ao vincular a conta Google. Tente novamente.',
        );
      },
    });
  }

  onForgotPassword(): void {
    const emailControl = this.form.get('email');
    const emailValue = String(emailControl?.value ?? '').trim();

    this.errorMessage.set(null);
    this.infoMessage.set(null);

    if (!emailValue || emailControl?.invalid) {
      emailControl?.markAsTouched();
      this.errorMessage.set('Informe um e-mail válido para redefinir sua senha.');
      return;
    }

    this.isLoading.set(true);

    this.authService.resetPassword(emailValue).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.infoMessage.set('Enviamos um e-mail com instruções para redefinir sua senha.');
      },
      error: (error) => {
        this.isLoading.set(false);
        const errorMap: { [key: string]: string } = {
          'auth/user-not-found': 'E-mail não encontrado.',
          'auth/invalid-email': 'E-mail inválido.',
          'auth/too-many-requests': 'Muitas tentativas. Tente novamente mais tarde.',
        };
        this.errorMessage.set(
          errorMap[error.code] ||
            'Não foi possível enviar o e-mail de redefinição. Tente novamente.',
        );
      },
    });
  }

  getFieldError(fieldName: string): string | null {
    const field = this.form.get(fieldName);
    if (!field || !field.errors || !field.touched) return null;

    if (field.errors['required']) return `${this.getFieldLabel(fieldName)} é obrigatório.`;
    if (field.errors['email']) return 'E-mail inválido.';
    if (field.errors['minlength'])
      return `${this.getFieldLabel(fieldName)} deve ter pelo menos ${field.errors['minlength'].requiredLength} caracteres.`;

    return null;
  }

  private getFieldLabel(fieldName: string): string {
    const labels: { [key: string]: string } = {
      email: 'E-mail',
      password: 'Senha',
    };
    return labels[fieldName] || fieldName;
  }
}
