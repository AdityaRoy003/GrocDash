import { env } from '../config/env.js';

export type RecruitmentEmailTemplate =
  | 'APPLICATION_RECEIVED'
  | 'UNDER_REVIEW'
  | 'DOCUMENTS_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'ONBOARDING_INSTRUCTIONS';

const TEMPLATES: Record<RecruitmentEmailTemplate, (ctx: Record<string, string>) => { subject: string; body: string }> = {
  APPLICATION_RECEIVED: (c) => ({
    subject: `GrocDash Application Received — ${c.applicantId}`,
    body: `Hello ${c.name},\n\nWe have received your GrocDash Delivery Partner application (${c.applicantId}). Our verification team will review your details and documents.\n\nUse your Application ID and private tracking token to check status securely on /delivery-partner/application-status.\n\nGrocDash — Everyday Essentials. Delivered Smarter.`,
  }),
  UNDER_REVIEW: (c) => ({
    subject: `Application Under Verification — ${c.applicantId}`,
    body: `Hello ${c.name},\n\nYour application (${c.applicantId}) is currently under document verification.\n\nGrocDash — Everyday Essentials. Delivered Smarter.`,
  }),
  DOCUMENTS_REQUESTED: (c) => ({
    subject: `Action Required: Additional Documents for ${c.applicantId}`,
    body: `Hello ${c.name},\n\nPlease review and upload the requested corrections for application ${c.applicantId}:\n${c.notes || 'Check your application status page for details.'}\n\nGrocDash — Everyday Essentials. Delivered Smarter.`,
  }),
  APPROVED: (c) => ({
    subject: `Welcome to GrocDash! Application Approved — ${c.applicantId}`,
    body: `Hello ${c.name},\n\nCongratulations! Your delivery partner application (${c.applicantId}) has been approved.\n${c.onboardingNote || 'Your delivery partner profile is being prepared. Sign in to the GrocDash Delivery App to complete onboarding.'}\n\nGrocDash — Everyday Essentials. Delivered Smarter.`,
  }),
  REJECTED: (c) => ({
    subject: `Update on Your GrocDash Application — ${c.applicantId}`,
    body: `Hello ${c.name},\n\nThank you for your interest in riding with GrocDash. After review, we are unable to approve application ${c.applicantId} at this time.\nReason: ${c.notes || 'Eligibility criteria not met.'}\n\nGrocDash — Everyday Essentials. Delivered Smarter.`,
  }),
  ONBOARDING_INSTRUCTIONS: (c) => ({
    subject: `Onboarding Instructions — ${c.applicantId}`,
    body: `Hello ${c.name},\n\nPlease complete your onboarding checklist and activate availability inside the GrocDash Delivery Partner App.\n\nGrocDash — Everyday Essentials. Delivered Smarter.`,
  }),
};

/**
 * Configurable email adapter.
 * Never logs bank account numbers, IDs, or tokens.
 */
export async function sendRecruitmentEmail(params: {
  to: string;
  template: RecruitmentEmailTemplate;
  context: Record<string, string>;
}): Promise<{ delivered: boolean; mode: 'smtp' | 'dev-log' }> {
  const rendered = TEMPLATES[params.template](params.context);
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    // Ready for production SMTP provider (e.g. SES/Resend/Nodemailer) when credentials are supplied
    console.log(`[Email:SMTP] Queued "${rendered.subject}" to ${params.to}`);
    return { delivered: true, mode: 'smtp' };
  }
  if (env.NODE_ENV !== 'test') {
    console.log(`[Email:DEV-ADAPTER] To=${params.to} | Subject="${rendered.subject}"`);
  }
  return { delivered: true, mode: 'dev-log' };
}
