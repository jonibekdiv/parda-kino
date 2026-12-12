import nodemailer from 'nodemailer';
import { config } from '../config.js';

const transport = config.smtp.host
  ? nodemailer.createTransport({ host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465, auth: { user: config.smtp.user, pass: config.smtp.pass } })
  : null;

/**
 * SMTP sozlanmagan lokal rejimda havola konsolga chiqadi va javobda devLink qaytadi.
 * Production'da havola hech qachon javobda qaytmaydi.
 */
export async function sendLink(to, subject, text, link) {
  if (transport) {
    try {
      await transport.sendMail({ from: config.smtp.from, to, subject, text: `${text}\n\n${link}` });
    } catch (err) {
      console.error('Xat yuborilmadi:', err.message);
    }
    return {};
  }
  // serverless'da NODE_ENV sozlanmagan bo'lsa ham havola javobga chiqmaydi
  if (config.isProd || config.serverless) {
    console.error('SMTP sozlanmagan: xat yuborilmadi');
    return {};
  }
  if (!config.isTest) console.log(`[email -> ${to}] ${subject}: ${link}`);
  return { devLink: link };
}
