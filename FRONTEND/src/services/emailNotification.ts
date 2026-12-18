export const emailNotificationService = {
  async sendEmailAlert(recipientEmail: string, subject: string, message: string, eventType: 'PAYMENT_PROCESSING' | 'SYSTEM_ANNOUNCEMENT' | 'BULK_IMPORT') {
    try {
      console.log(`[EmailNotificationAPI] Triggering ${eventType} email to ${recipientEmail}:`, { subject, message });
      
      // Simulate third-party email provider API payload (e.g., SendGrid/Resend)
      const payload = {
        from: 'notifications@wms.rw',
        to: recipientEmail,
        subject,
        text: message,
        html: `<div style="font-family:sans-serif;padding:20px;border-radius:10px;background:#f8fafc;"><h2>WMS Notification</h2><p>${message}</p></div>`,
        timestamp: new Date().toISOString()
      };

      // Store sent notification in localStorage for audit
      const sentLogs = JSON.parse(localStorage.getItem('wms_email_logs') || '[]');
      sentLogs.unshift(payload);
      localStorage.setItem('wms_email_logs', JSON.stringify(sentLogs.slice(0, 50)));

      return { success: true, messageId: 'msg_' + Date.now() };
    } catch (error) {
      console.error('Failed to send email notification:', error);
      return { success: false, error };
    }
  }
};
