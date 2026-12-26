import nodemailer from "nodemailer";

async function sendEmail(to: string[], subject: string, text: string): Promise<boolean> {
  if (to.length === 0) return false;

  // 1. Zoho Mail SMTP (e.g. info@dizcura.in)
  const zohoUser = process.env.ZOHO_USER?.trim();
  const zohoPass = process.env.ZOHO_APP_PASSWORD?.trim();
  if (zohoUser && zohoPass) {
    try {
      const port = Number(process.env.ZOHO_SMTP_PORT || 465);
      const transporter = nodemailer.createTransport({
        host: process.env.ZOHO_SMTP_HOST?.trim() || "smtp.zoho.in",
        port,
        secure: port === 465,
        auth: {
          user: zohoUser,
          pass: zohoPass,
        },
      });
      await transporter.sendMail({
        from: `Dizcura <${zohoUser}>`,
        to: to.join(", "),
        subject,
        text,
      });
      return true;
    } catch (err) {
      console.error("Zoho SMTP email error:", err);
    }
  }

  // 2. Resend (optional)
  if (process.env.RESEND_API_KEY) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "Dizcura <info@dizcura.in>",
          to,
          subject,
          text,
        }),
      });
      if (res.ok) return true;
    } catch (err) {
      console.error("Resend email error:", err);
    }
  }

  // 2. Gmail SMTP Fallback (e.g. imraniqbal704@gmail.com + App Password)
  if (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD) {
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: process.env.GMAIL_USER,
          pass: process.env.GMAIL_APP_PASSWORD,
        },
      });
      await transporter.sendMail({
        from: `Dizcura <${process.env.GMAIL_USER}>`,
        to: to.join(", "),
        subject,
        text,
      });
      return true;
    } catch (err) {
      console.error("Gmail SMTP email error:", err);
    }
  }

  return false;
}

export async function sendBookingAlerts(params: {
  businessName: string;
  ownerEmail?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  enquiryType: string;
  slotLabel?: string | null;
  message: string;
}) {
  const subject =
    params.enquiryType === "APPOINTMENT"
      ? `New 5-Min Appointment: ${params.customerName} at ${params.businessName}`
      : `New ${params.enquiryType} for ${params.businessName}`;

  const bodyText = [
    `Provider: ${params.businessName}`,
    `Patient: ${params.customerName} (${params.customerPhone})`,
    params.slotLabel ? `Slot: ${params.slotLabel} (5-min)` : null,
    `Message: ${params.message}`,
  ]
    .filter(Boolean)
    .join("\n");

  const to = [params.ownerEmail, params.customerEmail].filter(Boolean) as string[];
  await sendEmail(to, subject, bodyText);

  if (process.env.SMS_WEBHOOK_URL) {
    try {
      await fetch(process.env.SMS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone: params.customerPhone,
          subject,
          message: bodyText,
        }),
      });
    } catch (err) {
      console.error("SMS webhook alert failed:", err);
    }
  }
}

export async function sendAppointmentStatusEmail(params: {
  toEmail?: string | null;
  customerName: string;
  businessName: string;
  statusLabel: string;
  slotFormatted?: string | null;
  bookingId: string;
}) {
  if (!params.toEmail) return false;

  const subject = `Dizcura: Appointment ${params.statusLabel} - ${params.businessName}`;
  const text = [
    `Hello ${params.customerName},`,
    ``,
    `Your appointment with ${params.businessName} is now: ${params.statusLabel}.`,
    params.slotFormatted ? `Scheduled Slot (IST): ${params.slotFormatted} (5-min)` : null,
    `Booking ID: ${params.bookingId}`,
    ``,
    `Thank you for using Dizcura.`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  return await sendEmail([params.toEmail], subject, text);
}
