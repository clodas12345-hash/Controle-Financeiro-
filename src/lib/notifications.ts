import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { LOGO_BASE_64 } from './logoBase64';
import { getDueDateBusinessInfo } from './businessDays';

const HIGH_PRIORITY_CHANNEL_ID = 'lembretes_altos';

export async function initNotificationChannel(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.createChannel({
        id: HIGH_PRIORITY_CHANNEL_ID,
        name: 'Lembretes Críticos',
        description: 'Canal para notificações que exigem atenção imediata (Som, Vibração e Banner)',
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: 'default'
      });

      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: 'BILL_REMINDER_ACTIONS',
            actions: [
              {
                id: 'mark_paid',
                title: '✅ Marcar como Paga',
                input: false,
              },
            ],
          },
        ],
      });

      console.log('Canal de alta prioridade e Ações configurados com sucesso.');
    } catch (err) {
      console.warn('Erro ao configurar canal ou ações de notificação:', err);
    }
  }
}

export async function requestBatteryOptimizationExemption(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const exactStatus = await LocalNotifications.checkExactNotificationSetting();
    if (exactStatus.exact_alarm !== 'granted') {
      await LocalNotifications.changeExactNotificationSetting();
    }
  } catch (err) {
    console.warn('Exact alarm setting error:', err);
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.requestPermissions();
      const granted = status.display === 'granted';

      if (granted) {
        await initNotificationChannel();
        await requestBatteryOptimizationExemption();
      }

      return granted;
    } catch (err) {
      console.warn('requestNotificationPermission falhou no Capacitor:', err);
      return false;
    }
  } else if ('Notification' in window) {
    try {
      const perm = await Notification.requestPermission();
      return perm === 'granted';
    } catch (err) {
      console.warn('Notification.requestPermission falhou no Web:', err);
      return false;
    }
  }
  return false;
}

export async function sendAppNotification(title: string, options?: { body?: string; id?: number }) {
  if (Capacitor.isNativePlatform()) {
    try {
      await initNotificationChannel();
      await LocalNotifications.schedule({
        notifications: [
          {
            title,
            body: options?.body || '',
            id: options?.id || Math.floor(Math.random() * 1000000) + 1,
            channelId: HIGH_PRIORITY_CHANNEL_ID,
            actionTypeId: 'BILL_REMINDER_ACTIONS',
            smallIcon: 'ic_stat_icon',
            largeIcon: 'ic_stat_icon',
            sound: 'default'
          }
        ]
      });
      return;
    } catch (capErr) {
      console.warn('LocalNotifications.schedule falhou:', capErr);
    }
  } else if ('Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body: options?.body || '',
        icon: '/logo.png',
        badge: '/logo.png',
      });
    } catch (webErr) {
      console.warn('Web Notification falhou:', webErr);
    }
  }
}

export async function checkExactAlarmSetting(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return true;
  try {
    const res = await LocalNotifications.checkExactNotificationSetting();
    return res.exact_alarm === 'granted';
  } catch (e) {
    return true;
  }
}

export async function openExactAlarmSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.changeExactNotificationSetting();
  } catch (e) {
    console.warn('Error opening exact alarm settings:', e);
  }
}

export async function scheduleTestNotification(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await initNotificationChannel();
      const id = Math.floor(Math.random() * 1000000) + 1;
      await LocalNotifications.schedule({
        notifications: [
          {
            id,
            title: 'Teste de Lembrete',
            body: 'Arraste a notificação para baixo para ver o botão "Marcar como Paga".',
            channelId: HIGH_PRIORITY_CHANNEL_ID,
            actionTypeId: 'BILL_REMINDER_ACTIONS',
            smallIcon: 'ic_stat_icon',
            largeIcon: 'ic_stat_icon',
            schedule: {
              at: new Date(Date.now() + 5000),
              allowWhileIdle: true,
            },
            isExactNotification: true,
            sound: 'default',
          }
        ]
      });
      console.log('Notificação de teste com ação agendada com sucesso.');
    } catch (err) {
      console.warn('Erro ao agendar notificação de teste:', err);
    }
  }
}

const REMINDER_NOTIFICATION_BASE_ID = 8000;
const MAX_REMINDER_IDS = 150;

export async function cancelDueBillsReminders(): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    try {
      const idsToCancel = [];
      for (let i = 1; i <= MAX_REMINDER_IDS; i++) {
        idsToCancel.push({ id: REMINDER_NOTIFICATION_BASE_ID + i });
      }
      await LocalNotifications.cancel({ notifications: idsToCancel });
    } catch (err) {
      console.warn('Erro ao cancelar lembretes recorrentes:', err);
    }
  }
  localStorage.removeItem('fin_control_last_due_reminder_time');
}

export function toLocalDateStr(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const clean = (dateStr || '').split('T')[0];
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || isNaN(parts[0]) || isNaN(parts[1]) || isNaN(parts[2])) {
    return dateStr;
  }
  const dt = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  dt.setDate(dt.getDate() + days);
  return toLocalDateStr(dt);
}

export async function syncDueBillsRecurringReminders(dueBills: any[], dueTransactions: any[]): Promise<void> {
  const reminderDays = Number(localStorage.getItem('fin_control_reminder_days_v1') || 2);
  
  const allItems = [
    ...(dueBills || []).map(b => ({ id: b.id, title: b.title, amount: b.amount, dueDate: b.dueDate, type: 'bill' })),
    ...(dueTransactions || []).map(t => ({ id: t.id, title: t.description || 'Despesa', amount: t.amount, dueDate: t.date, type: 'tx' }))
  ];

  if (allItems.length === 0) {
    await cancelDueBillsReminders();
    return;
  }

  if (Capacitor.isNativePlatform()) {
    try {
      await initNotificationChannel();

      // Cancel previous scheduled reminders before rescheduling
      const idsToCancel = [];
      for (let i = 1; i <= MAX_REMINDER_IDS; i++) {
        idsToCancel.push({ id: REMINDER_NOTIFICATION_BASE_ID + i });
      }
      await LocalNotifications.cancel({ notifications: idsToCancel });

      const now = Date.now();
      const checkHours = [9, 13, 18, 21]; // 4 fixed clock slots per day
      const newNotifications: any[] = [];
      let globalIdx = 1;

      const currencyFormatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

      // Schedule reminders for the upcoming 7 days respecting the Brazilian business day rule & reminderDays setting
      for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
        const targetDate = new Date();
        targetDate.setDate(targetDate.getDate() + dayOffset);
        const targetDateStr = toLocalDateStr(targetDate);

        for (const item of allItems) {
          if (globalIdx > MAX_REMINDER_IDS) break;

          const dueInfo = getDueDateBusinessInfo(item.dueDate);
          const effectiveDueDate = dueInfo.effectiveDueDate;
          const reminderStartDateStr = addDaysToDateStr(effectiveDueDate, -reminderDays);

          // If the target date is before the calculated reminder start date, don't notify yet
          if (targetDateStr < reminderStartDateStr) {
            continue;
          }

          // If already past the effective due date, don't keep notifying more than 7 days past due
          const partsEff = effectiveDueDate.split('-').map(Number);
          const effDt = new Date(partsEff[0], partsEff[1] - 1, partsEff[2], 12, 0, 0);
          const targetDt = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 12, 0, 0);
          const daysPastDue = Math.round((targetDt.getTime() - effDt.getTime()) / (1000 * 60 * 60 * 24));
          if (daysPastDue > 7) {
            continue;
          }

          const amountFormatted = currencyFormatter.format(item.amount);
          let title = '';
          let body = '';

          if (targetDateStr < effectiveDueDate) {
            // Conta a vencer em breve (dentro do prazo de antecedência)
            title = `⏰ Conta a Vencer: ${item.title}`;
            if (dueInfo.isNonBusinessDay) {
              const reasonText = dueInfo.holidayName ? dueInfo.holidayName.split(' ')[0] : dueInfo.originalDayOfWeek.slice(0, 3);
              body = `Valor: ${amountFormatted} • Vencimento: ${dueInfo.formattedOriginal} (${reasonText}) ➔ 1º dia útil: ${dueInfo.formattedEffective} (${dueInfo.effectiveDayOfWeek}). Toque em "Marcar como Paga" para quitar!`;
            } else {
              body = `Valor: ${amountFormatted} • Vencimento: ${dueInfo.formattedEffective} (${dueInfo.effectiveDayOfWeek}). Toque em "Marcar como Paga" para quitar!`;
            }
          } else if (targetDateStr === effectiveDueDate) {
            // Vence hoje (dia útil legal de vencimento)
            if (dueInfo.isNonBusinessDay) {
              title = `⏰ Vence Hoje no 1º Dia Útil: ${item.title}`;
              body = `Valor: ${amountFormatted} • Vence hoje no 1º dia útil! (Vencimento original: ${dueInfo.formattedOriginal} - ${dueInfo.holidayName || dueInfo.originalDayOfWeek}). Pague sem juros! Toque em "Marcar como Paga".`;
            } else {
              title = `⏰ Conta Vence Hoje: ${item.title}`;
              body = `Valor: ${amountFormatted} • Vencimento: Hoje, ${dueInfo.formattedEffective} (${dueInfo.effectiveDayOfWeek}). Toque em "Marcar como Paga" para quitar!`;
            }
          } else {
            // Conta em atraso (passou do 1º dia útil)
            title = `⚠️ Conta Atrasada: ${item.title}`;
            if (dueInfo.isNonBusinessDay) {
              body = `Valor: ${amountFormatted} • Venceu no 1º dia útil (${dueInfo.formattedEffective}). Vencimento original: ${dueInfo.formattedOriginal}. Toque em "Marcar como Paga" para quitar!`;
            } else {
              body = `Valor: ${amountFormatted} • Venceu em ${dueInfo.formattedEffective} (${dueInfo.effectiveDayOfWeek}). Toque em "Marcar como Paga" para quitar!`;
            }
          }

          for (const h of checkHours) {
            const checkTime = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), h, 0, 0);
            if (checkTime.getTime() > now && globalIdx <= MAX_REMINDER_IDS) {
              newNotifications.push({
                id: REMINDER_NOTIFICATION_BASE_ID + globalIdx++,
                title,
                body,
                extra: {
                  billId: item.id,
                  itemType: item.type,
                  originalDueDate: item.dueDate,
                  effectiveDueDate: dueInfo.effectiveDueDate,
                },
                schedule: {
                  at: checkTime,
                  allowWhileIdle: true,
                },
                isExactNotification: true,
                channelId: HIGH_PRIORITY_CHANNEL_ID,
                actionTypeId: 'BILL_REMINDER_ACTIONS',
                smallIcon: 'ic_stat_icon',
                largeIcon: 'ic_stat_icon',
                sound: 'default',
              });
            }
          }
        }
      }

      if (newNotifications.length > 0) {
        await LocalNotifications.schedule({ notifications: newNotifications });
        console.log(`Agendados ${newNotifications.length} lembretes com regra de dia útil para ${allItems.length} contas.`);
      }
    } catch (err) {
      console.warn('Erro ao agendar lembretes individuais de contas:', err);
    }
  }
}


