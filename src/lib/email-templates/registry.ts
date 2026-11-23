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
    component: (data: { path?: string }) => AppNotice({ template: name, ...(data.path ? { path: data.path } : {}) }),
    subject: emailNotice(name).subject,
    displayName: emailNotice(name).subject,
    previewData: {},
  }])),
}
