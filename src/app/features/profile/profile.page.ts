import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Auth } from '@angular/fire/auth';
import { AuthService } from '../../core/auth/auth.service';
import { AuthSessionService } from '../../core/auth/auth-session.service';
import { NotificationsService } from '../../core/notifications/notifications.service';
import { TAMANHOS_TEXTO, TemaEscolha, ThemeService } from '../../core/ui/theme.service';
import { ToastService } from '../../core/ui/toast.service';
import { UserAvatarComponent } from '../../shared/components/user-avatar/user-avatar.component';

/** Seu perfil: nome e foto, senha e acesso, aparência (tema e tamanho do texto) e sair da conta. */
@Component({
  selector: 'app-profile-page',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, UserAvatarComponent],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly firebaseAuth = inject(Auth);
  private readonly session = inject(AuthSessionService);
  private readonly notif = inject(NotificationsService);
  private readonly toast = inject(ToastService);
  readonly auth = inject(AuthService);
  readonly tema = inject(ThemeService);

  readonly usuario = this.auth.currentUserData;
  readonly salvando = signal(false);
  readonly enviandoSenha = signal(false);
  readonly fotoArquivo = signal<File | null>(null);
  readonly fotoPreview = signal<string | null>(null);
  readonly erroFoto = signal<string | null>(null);

  readonly form = this.fb.nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(80)]],
    lastName: ['', [Validators.required, Validators.maxLength(80)]],
  });

  readonly nomeCompleto = computed(() => {
    const u = this.usuario();
    return u ? `${u.firstName} ${u.lastName}`.trim() : '';
  });
  readonly foto = computed(() => this.fotoPreview() || this.usuario()?.avatarUrl || '');

  /** Como a pessoa entra: só quem tem senha recebe o e-mail para trocá-la. */
  readonly provedores = computed(() => {
    this.usuario(); // recalcula quando a sessão muda
    return this.firebaseAuth.currentUser?.providerData.map((p) => p.providerId) ?? [];
  });
  readonly temSenha = computed(() => this.provedores().includes('password'));
  readonly temGoogle = computed(() => this.provedores().includes('google.com'));

  readonly temas: ReadonlyArray<[TemaEscolha, string, string, string]> = [
    ['claro', 'light_mode', 'Claro', 'Fundo claro, bom para usar de dia.'],
    ['escuro', 'dark_mode', 'Escuro', 'Fundo escuro, cansa menos a vista à noite.'],
    ['auto', 'brightness_auto', 'Automático', 'Segue o que está configurado no aparelho.'],
  ];
  readonly tamanhos = TAMANHOS_TEXTO;

  constructor() {
    // Preenche o formulário quando os dados do usuário chegam (sem apagar o que a pessoa já digitou).
    effect(() => {
      const u = this.usuario();
      if (u && this.form.pristine) {
        this.form.setValue({ firstName: u.firstName, lastName: u.lastName });
      }
    });
  }

  descTexto(v: number): string {
    return v === 1 ? 'Tamanho padrão' : v < 1 ? 'Cabe mais coisa na tela' : 'Mais fácil de ler';
  }

  escolherFoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      this.erroFoto.set('Escolha um arquivo de imagem (foto).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.erroFoto.set('A foto deve ter no máximo 5 MB.');
      return;
    }

    this.erroFoto.set(null);
    this.fotoArquivo.set(file);
    const reader = new FileReader();
    reader.onload = (e) => this.fotoPreview.set(e.target?.result as string);
    reader.readAsDataURL(file);
  }

  cancelarFoto(): void {
    this.fotoArquivo.set(null);
    this.fotoPreview.set(null);
    this.erroFoto.set(null);
  }

  salvar(): void {
    const uid = this.firebaseAuth.currentUser?.uid;
    if (this.form.invalid || !uid) {
      this.form.markAllAsTouched();
      return;
    }

    const { firstName, lastName } = this.form.getRawValue();
    this.salvando.set(true);
    this.auth.updateUserProfile(uid, firstName.trim(), lastName.trim(), this.fotoArquivo() ?? undefined).subscribe({
      next: () => {
        this.salvando.set(false);
        this.cancelarFoto();
        this.form.markAsPristine();
        this.toast.mostrar('Perfil atualizado.');
      },
      error: () => {
        this.salvando.set(false);
        this.toast.erro('Não foi possível salvar o perfil. Tente de novo.');
      },
    });
  }

  trocarSenha(): void {
    const email = this.usuario()?.email;
    if (!email) return;

    this.enviandoSenha.set(true);
    this.auth.resetPassword(email).subscribe({
      next: () => {
        this.enviandoSenha.set(false);
        this.toast.mostrar(`Enviamos um e-mail para ${email} com o link para trocar a senha.`);
      },
      error: () => {
        this.enviandoSenha.set(false);
        this.toast.erro('Não foi possível enviar o e-mail. Tente de novo.');
      },
    });
  }

  sair(): void {
    this.session.signOut().subscribe({
      next: () => {
        this.notif.limpar();
        this.router.navigate(['/sign-in']);
      },
      error: () => this.toast.erro('Não foi possível sair. Tente de novo.'),
    });
  }
}
