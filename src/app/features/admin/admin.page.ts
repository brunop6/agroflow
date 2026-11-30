import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Firestore,
  Timestamp,
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from '@angular/fire/firestore';

interface DevReportRow {
  id: string;
  userId: string;
  description: string;
  context: string | null;
  severity: 'baixa' | 'media' | 'alta';
  status: string;
  createdAt: Date;
}

interface SupportTicketRow {
  id: string;
  userId: string;
  subject: string;
  description: string;
  status: string;
  createdAt: Date;
}

const DEV_REPORT_STATUSES = ['aberto', 'em_andamento', 'resolvido'];
const SUPPORT_TICKET_STATUSES = ['aguardando_humano', 'em_atendimento', 'resolvido'];

/**
 * Tela de admin -- só para os 2 devs do TCC (ver core/auth/admin.guard.ts
 * e isAdmin() em firestore.rules). Mostra e permite triar os chamados que
 * o agente de IA cria em dev_report/support_ticket; hoje só dava pra ver
 * isso no console do Firebase.
 */
@Component({
  selector: 'app-admin-page',
  imports: [CommonModule, FormsModule],
  templateUrl: './admin.page.html',
  styleUrl: './admin.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminPage implements OnInit {
  private readonly firestore = inject(Firestore);

  readonly devReports = signal<DevReportRow[]>([]);
  readonly supportTickets = signal<SupportTicketRow[]>([]);
  readonly isLoading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly devReportStatuses = DEV_REPORT_STATUSES;
  readonly supportTicketStatuses = SUPPORT_TICKET_STATUSES;

  ngOnInit(): void {
    this.refresh();
  }

  async refresh(): Promise<void> {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    try {
      const [devSnap, ticketSnap] = await Promise.all([
        getDocs(query(collection(this.firestore, 'dev_report'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(this.firestore, 'support_ticket'), orderBy('createdAt', 'desc'))),
      ]);

      this.devReports.set(
        devSnap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            userId: v['userId'] ?? '',
            description: v['description'] ?? '',
            context: v['context'] ?? null,
            severity: v['severity'] ?? 'media',
            status: v['status'] ?? 'aberto',
            createdAt: (v['createdAt'] as Timestamp | undefined)?.toDate?.() ?? new Date(0),
          };
        })
      );

      this.supportTickets.set(
        ticketSnap.docs.map((d) => {
          const v = d.data();
          return {
            id: d.id,
            userId: v['userId'] ?? '',
            subject: v['subject'] ?? '',
            description: v['description'] ?? '',
            status: v['status'] ?? 'aguardando_humano',
            createdAt: (v['createdAt'] as Timestamp | undefined)?.toDate?.() ?? new Date(0),
          };
        })
      );
    } catch (err) {
      console.error('Erro ao carregar chamados:', err);
      this.errorMessage.set('Não foi possível carregar os chamados. Confira se sua conta está na lista de admins.');
    } finally {
      this.isLoading.set(false);
    }
  }

  async setDevReportStatus(row: DevReportRow, status: string): Promise<void> {
    await updateDoc(doc(this.firestore, 'dev_report', row.id), {
      status,
      updatedAt: Timestamp.now(),
    });
    this.devReports.update((rows) => rows.map((r) => (r.id === row.id ? { ...r, status } : r)));
  }

  async setSupportTicketStatus(row: SupportTicketRow, status: string): Promise<void> {
    await updateDoc(doc(this.firestore, 'support_ticket', row.id), {
      status,
      updatedAt: Timestamp.now(),
    });
    this.supportTickets.update((rows) => rows.map((r) => (r.id === row.id ? { ...r, status } : r)));
  }

  severityClass(severity: string): string {
    if (severity === 'alta') return 'warning';
    if (severity === 'baixa') return 'offline';
    return 'online';
  }

  statusClass(status: string): string {
    if (status === 'resolvido') return 'online';
    if (status === 'em_andamento' || status === 'em_atendimento') return 'warning';
    return 'offline';
  }
}
