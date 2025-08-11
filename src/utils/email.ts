import nodemailer from 'nodemailer';
import config from '../config/config';

const transporter = nodemailer.createTransport({
  host: config.email.host,
  port: config.email.port,
  secure: false,
  auth: {
    user: config.email.username,
    pass: config.email.password
  }
} as nodemailer.TransportOptions);

interface EmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  attachments?: Array<{
    filename: string;
    path: string;
    content?: Buffer | string;
    contentType?: string;
  }>;
}

async function sendEmail(options: EmailOptions): Promise<boolean> {
  try {
    // Prepare attachments for Nodemailer
    const attachments = options.attachments?.map((attachment) => {
      return {
        filename: attachment.filename,
        path: attachment.path,
        contentType: attachment.contentType || 'application/octet-stream'
      };
    });

    const mailOptions = {
      from: config.email.replyaddress,
      to: options.to,
      subject: options.subject,
      html: options.html,
      attachments: attachments
    };

    console.log('Sending email with options:', {
      to: mailOptions.to,
      subject: mailOptions.subject,
      attachments: attachments?.map((a) => ({ filename: a.filename, path: a.path }))
    });

    const info = await transporter.sendMail(mailOptions);
    console.log('Email sent:', info.messageId);
    console.log('Preview URL: ' + nodemailer.getTestMessageUrl(info));
    return true;
  } catch (error) {
    console.error('Error sending email:', error);
    return false;
  }
}

const emailService = {
  sendEmail
};

export default emailService;
