import type { ComponentType } from 'react'
import { template as invitationTest } from './invitation-test'
import { AppNotice } from './app-notice'
import { EMAIL_TEMPLATES, emailNotice } from '../email-templates'

export interface TemplateEntry {
  component: ComponentType<any>
  subject: string | ((data: Record<string, any>) => string)
  displayName?: string
  previewData?: Record<string, any>
  /** Fixed recipient — overrides caller-provided recipientEmail when set. */
  to?: string
}

/**
 * Template registry — maps template names to their React Email components.
 * Import and register new templates here after creating them in this directory.
 *
 * Example:
 *   import { template as welcomeTemplate } from './welcome'
 *   // then add to TEMPLATES: 'welcome': welcomeTemplate
 */
export const TEMPLATES: Record<string, TemplateEntry> = {
  'invitation-test': invitationTest,
  ...Object.fromEntries(EMAIL_TEMPLATES.map((name) => [name, {
    component: (data: {
      path?: string;
      ticket_number?: string;
      ticket_subject?: string;
      due_at?: string;
      booking_when?: string;
      booking_link?: string;
      booking_practice?: string;
      booking_phone?: string;
    }) =>
      AppNotice({
        template: name,
        ...(data.path ? { path: data.path } : {}),
        ...(data.ticket_number ? { ticket_number: data.ticket_number } : {}),
        ...(data.ticket_subject ? { ticket_subject: data.ticket_subject } : {}),
        ...(data.due_at ? { due_at: data.due_at } : {}),
        ...(data.booking_when ? { booking_when: data.booking_when } : {}),
        ...(data.booking_link ? { booking_link: data.booking_link } : {}),
        ...(data.booking_practice ? { booking_practice: data.booking_practice } : {}),
        ...(data.booking_phone ? { booking_phone: data.booking_phone } : {}),
      }),
    subject:
      name === "support_ticket_overdue"
        ? (data: Record<string, string | undefined>) => emailNotice(name, data).subject
        : emailNotice(name).subject,
    displayName: emailNotice(name).subject,
    previewData: {},
  }])),
}
