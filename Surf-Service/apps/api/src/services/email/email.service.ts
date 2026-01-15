import { env } from "@/config/env";
import { BaseService } from "../base.service";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

type EmailOptions = {
  to: string;
  subject: string;
  text?: string;
  html?: string;
  userId?: string;
};

type EmailResult =
  | { success: true; id: string }
  | { success: false; error: string };

type ResendResponse = {
  id: string;
};

type ResendError = {
  statusCode: number;
  message: string;
  name: string;
};

const RESEND_API_URL = "https://api.resend.com/emails";
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60000; // 1 minute

/**
 * Email Service
 * Handles sending emails via Resend API
 * Uses BaseService for base infrastructure
 */
class EmailService extends BaseService {
  private fromAddress: string;
  private rateLimitMap = new Map<string, number[]>();

  constructor() {
    super();
    this.fromAddress = env.EMAIL_FROM || "noreply@mail.meet.surf";
  }

  private isRateLimited(userId: string): boolean {
    const now = Date.now();
    const windowStart = now - RATE_LIMIT_WINDOW_MS;
    const timestamps = this.rateLimitMap.get(userId) || [];
    const recentSends = timestamps.filter((t) => t > windowStart);
    this.rateLimitMap.set(userId, recentSends);
    return recentSends.length >= RATE_LIMIT_MAX;
  }

  private recordSend(userId: string): void {
    const timestamps = this.rateLimitMap.get(userId) || [];
    timestamps.push(Date.now());
    this.rateLimitMap.set(userId, timestamps);
  }

  async send(options: EmailOptions): Promise<EmailResult> {
    const { to, subject, text, html, userId } = options;

    if (!env.RESEND_API_KEY) {
      console.warn("[EmailService] Resend API key not configured");
      return { success: false, error: "Email service not configured" };
    }

    if (!text && !html) {
      return { success: false, error: "Email must have text or html content" };
    }

    // Rate limiting check
    if (userId && this.isRateLimited(userId)) {
      console.warn(`[EmailService] Rate limit exceeded for user: ${userId}`);
      return { success: false, error: "Rate limit exceeded. Please try again later." };
    }

    try {
      const requestBody = {
        from: this.fromAddress,
        to: [to],
        subject,
        ...(text && { text }),
        ...(html && { html }),
      };

      console.log("[EmailService] Sending email to:", to);

      const response = await fetch(RESEND_API_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const responseText = await response.text();
      console.log("[EmailService] Response status:", response.status);
      console.log("[EmailService] Response body:", responseText);

      if (!response.ok) {
        let errorMessage = "Unknown error";
        try {
          const errorData = JSON.parse(responseText) as ResendError;
          errorMessage = errorData.message || "Unknown error";
        } catch {
          errorMessage = responseText || "Unknown error";
        }
        console.error("[EmailService] Resend error:", errorMessage);
        return { success: false, error: errorMessage };
      }

      const data = JSON.parse(responseText) as ResendResponse;

      // Record successful send for rate limiting
      if (userId) {
        this.recordSend(userId);
      }

      return { success: true, id: data.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error";
      console.error("[EmailService] Exception:", message);
      return { success: false, error: message };
    }
  }

  async sendContactInvitation(
    to: string,
    senderName: string,
    userId?: string
  ): Promise<EmailResult> {
    const loginUrl = `${env.FRONTEND_URL}/login`;

    const safeSenderName = escapeHtml(senderName);
    return this.send({
      to,
      subject: "You've been invited to join the best Meet platform",
      text: `${senderName} has invited you to join the best Meet platform. Join here: ${loginUrl}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #000;">You've been invited to join the best Meet platform!</h2>
          <p><strong>${safeSenderName}</strong> has invited you to join our platform.</p>
          <p style="color: #666; margin: 20px 0;">Connect with your contacts, create teams, schedule meetings, and enjoy seamless video calls on the best Meet platform.</p>
          <p>
            <a href="${loginUrl}" style="display: inline-block; padding: 12px 24px; background: #000; color: #fff; text-decoration: none; border-radius: 6px;">
              Join Now
            </a>
          </p>
          <p style="color: #666; font-size: 14px;">
            Or copy this link: ${loginUrl}
          </p>
        </div>
      `,
      userId,
    });
  }

  async sendContactRequestNotification(
    to: string,
    senderName: string,
    userId?: string
  ): Promise<EmailResult> {
    const appUrl = `${env.FRONTEND_URL}/app`;

    const safeSenderName = escapeHtml(senderName);
    return this.send({
      to,
      subject: `${senderName} wants to connect with you`,
      text: `${senderName} sent you a contact request on Meet. View it here: ${appUrl}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>New Contact Request</h2>
          <p><strong>${safeSenderName}</strong> wants to connect with you on Meet.</p>
          <p>
            <a href="${appUrl}" style="display: inline-block; padding: 12px 24px; background: #000; color: #fff; text-decoration: none; border-radius: 6px;">
              View Request
            </a>
          </p>
        </div>
      `,
      userId,
    });
  }

  async sendCallInvitation(
    to: string,
    callId: string,
    callName: string,
    inviterName: string,
    userId?: string
  ): Promise<EmailResult> {
    const callUrl = `${env.FRONTEND_URL}/app/call/${callId}`;

    const safeInviterName = escapeHtml(inviterName);
    const safeCallName = escapeHtml(callName);
    return this.send({
      to,
      subject: `${inviterName} invited you to a call`,
      text: `${inviterName} is inviting you to join: ${callName}\n\nJoin here: ${callUrl}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>You're invited to a call</h2>
          <p><strong>${safeInviterName}</strong> is inviting you to join: <strong>${safeCallName}</strong></p>
          <p>
            <a href="${callUrl}" style="display: inline-block; padding: 12px 24px; background: #000; color: #fff; text-decoration: none; border-radius: 6px;">
              Join Call
            </a>
          </p>
          <p style="color: #666; font-size: 14px;">
            Or copy this link: ${callUrl}
          </p>
        </div>
      `,
      userId,
    });
  }

  async sendMeetingInvitation(data: {
    to: string;
    title: string;
    description?: string;
    formattedDate: string;
    formattedTime: string;
    duration: string;
    creatorName: string;
    meetingLink: string;
    userId?: string;
  }): Promise<EmailResult> {
    const {
      to,
      title,
      description,
      formattedDate,
      formattedTime,
      duration,
      creatorName,
      meetingLink,
      userId,
    } = data;

    const safeCreatorName = escapeHtml(creatorName);
    const safeTitle = escapeHtml(title);
    const safeDescription = description ? escapeHtml(description) : "";
    const safeFormattedDate = escapeHtml(formattedDate);
    const safeFormattedTime = escapeHtml(formattedTime);
    const safeDuration = escapeHtml(duration);

    return this.send({
      to,
      subject: `Meeting Invitation: ${title}`,
      text: `${creatorName} has invited you to a meeting.\n\nTitle: ${title}\nDate: ${formattedDate}\nTime: ${formattedTime}\nDuration: ${duration}${description ? `\nDescription: ${description}` : ""}\n\nJoin: ${meetingLink}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: #000; color: #fff; padding: 24px; text-align: center;">
            <h1 style="margin: 0; font-size: 24px;">Meeting Invitation</h1>
          </div>
          <div style="padding: 24px;">
            <p><strong>${safeCreatorName}</strong> has invited you to a meeting.</p>
            <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <h2 style="margin: 0 0 16px;">${safeTitle}</h2>
              <p style="margin: 8px 0;"><strong>Date:</strong> ${safeFormattedDate}</p>
              <p style="margin: 8px 0;"><strong>Time:</strong> ${safeFormattedTime}</p>
              <p style="margin: 8px 0;"><strong>Duration:</strong> ${safeDuration}</p>
              ${safeDescription ? `<p style="margin: 8px 0;"><strong>Description:</strong> ${safeDescription}</p>` : ""}
            </div>
            <p>
              <a href="${meetingLink}" style="display: inline-block; padding: 12px 24px; background: #000; color: #fff; text-decoration: none; border-radius: 6px;">
                Join Meeting
              </a>
            </p>
            <p style="color: #666; font-size: 14px;">
              Or copy this link: ${meetingLink}
            </p>
          </div>
        </div>
      `,
      userId,
    });
  }

  async sendContactFormMessage(data: {
    name: string;
    email: string;
    company?: string;
    subject: string;
    message: string;
  }): Promise<EmailResult> {
    const { name, email, company, subject, message } = data;

    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const safeCompany = company ? escapeHtml(company) : "";
    const safeSubject = escapeHtml(subject);
    const safeMessage = escapeHtml(message);

    const subjectMap: Record<string, string> = {
      general: "General Inquiry",
      sales: "Sales / Enterprise",
      support: "Technical Support",
      partnership: "Partnership",
      press: "Press / Media",
    };

    return this.send({
      to: "hi@surf.live",
      subject: `[Contact Form] ${subjectMap[subject] || subject} from ${name}`,
      text: `New contact form submission:\n\nName: ${name}\nEmail: ${email}${company ? `\nCompany: ${company}` : ""}\nSubject: ${subjectMap[subject] || subject}\n\nMessage:\n${message}`,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
          <div style="background: #000; color: #fff; padding: 24px; text-align: center;">
            <h1 style="margin: 0; font-size: 24px;">New Contact Form Submission</h1>
          </div>
          <div style="padding: 24px;">
            <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <p style="margin: 8px 0;"><strong>Name:</strong> ${safeName}</p>
              <p style="margin: 8px 0;"><strong>Email:</strong> <a href="mailto:${safeEmail}">${safeEmail}</a></p>
              ${safeCompany ? `<p style="margin: 8px 0;"><strong>Company:</strong> ${safeCompany}</p>` : ""}
              <p style="margin: 8px 0;"><strong>Subject:</strong> ${subjectMap[safeSubject] || safeSubject}</p>
            </div>
            <div style="margin-top: 20px;">
              <h3>Message:</h3>
              <p style="white-space: pre-wrap;">${safeMessage}</p>
            </div>
            <hr style="margin: 30px 0; border: none; border-top: 1px solid #eee;" />
            <p style="color: #666; font-size: 14px;">
              Reply directly to this email to respond to ${safeName}.
            </p>
          </div>
        </div>
      `,
    });
  }
}

export const emailService = new EmailService();
