import { CommonModule, NgOptimizedImage } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-sign-up.page',
  imports: [CommonModule, NgOptimizedImage, RouterLink, ReactiveFormsModule],
  templateUrl: './sign-up.page.html',
  styleUrl: './sign-up.page.scss',
})
export class SignUpPage {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);

  form: FormGroup;
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  selectedAvatarFile = signal<File | null>(null);
  avatarPreview = signal<string | null>(null);

  constructor() {
    this.form = this.fb.group({
      firstName: ['', [Validators.required, Validators.minLength(2)]],
      lastName: ['', [Validators.required, Validators.minLength(2)]],
      email: ['', [Validators.required, Validators.email]],
      phone: ['', Validators.required],
      farm: [''],
      region: [''],
      password: ['', [Validators.required, Validators.minLength(8)]],
      terms: [false, Validators.requiredTrue],
    });
  }

  onAvatarChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (file) {
      // Validar tipo de arquivo
      if (!file.type.startsWith('image/')) {
        this.errorMessage.set('Por favor, selecione uma imagem válida.');
        return;
      }

      // Validar tamanho (máx 5MB)
      if (file.size > 5 * 1024 * 1024) {
        this.errorMessage.set('A imagem deve ter no máximo 5MB.');
        return;
      }

      this.selectedAvatarFile.set(file);
      this.errorMessage.set(null);

      // Gerar preview
      const reader = new FileReader();
      reader.onload = (e) => {
        this.avatarPreview.set(e.target?.result as string);
      };
      reader.readAsDataURL(file);
    }
  }

  onSubmit(): void {
    if (this.form.invalid) {
      this.errorMessage.set('Por favor, preencha todos os campos obrigatórios com dados válidos.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const signUpData = {
      ...this.form.value,
      avatar: this.selectedAvatarFile(),
    };

    this.authService.signUp(signUpData).subscribe({
      next: () => {
        this.router.navigate(['/dashboard']);
      },
      error: (error) => {
        this.isLoading.set(false);
        const errorMap: { [key: string]: string } = {
          'auth/email-already-in-use': 'Este e-mail já está registrado.',
          'auth/weak-password': 'A senha é muito fraca.',
          'auth/invalid-email': 'E-mail inválido.',
        };
        this.errorMessage.set(
          errorMap[error.code] || 'Erro ao criar conta. Tente novamente.'
        );
      },
    });
  }

  getFieldError(fieldName: string): string | null {
    const field = this.form.get(fieldName);
    if (!field || !field.errors || !field.touched) return null;

    if (field.errors['required']) return `${this.getFieldLabel(fieldName)} é obrigatório.`;
    if (field.errors['minlength']) return `${this.getFieldLabel(fieldName)} deve ter pelo menos ${field.errors['minlength'].requiredLength} caracteres.`;
    if (field.errors['email']) return 'E-mail inválido.';

    return null;
  }

  private getFieldLabel(fieldName: string): string {
    const labels: { [key: string]: string } = {
      firstName: 'Nome',
      lastName: 'Sobrenome',
      email: 'E-mail',
      phone: 'Telefone',
      password: 'Senha',
      terms: 'Termos de serviço',
    };
    return labels[fieldName] || fieldName;
  }
}
