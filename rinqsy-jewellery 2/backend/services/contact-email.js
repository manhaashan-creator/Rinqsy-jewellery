const nodemailer = require('nodemailer');

const ADMIN_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || 'manhaashan@gmail.com';

async function sendContactEmail({ name, email, message }) {
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const port = Number(process.env.SMTP_PORT || 587);

    if (!host || !user || !pass) {
        throw new Error('SMTP_HOST, SMTP_USER and SMTP_PASS must be configured to send contact emails.');
    }
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('SMTP_PORT must be a valid port number.');
    }

    const transporter = nodemailer.createTransport({
        host,
        port,
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 20000,
        secure: process.env.SMTP_SECURE
            ? process.env.SMTP_SECURE.toLowerCase() === 'true'
            : port === 465,
        auth: { user, pass }
    });

    await transporter.sendMail({
        from: process.env.EMAIL_FROM || user,
        to: ADMIN_EMAIL,
        replyTo: email,
        subject: `Rinqsy contact enquiry from ${name}`,
        text: [
            'A new contact enquiry was submitted on Rinqsy Jewellery.',
            '',
            `Name: ${name}`,
            `Email: ${email}`,
            '',
            'Message:',
            message
        ].join('\n')
    });

    return { adminSent: true };
}

module.exports = sendContactEmail;
