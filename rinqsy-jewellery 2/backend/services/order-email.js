const nodemailer = require('nodemailer');

const ADMIN_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL || 'manhaashan@gmail.com';

function formatCurrency(value) {
    return `Rs. ${Number(value).toLocaleString('en-PK')}`;
}

function createOrderSummary(order) {
    const items = order.items
        .map(item => `${item.name} × ${item.quantity} — ${formatCurrency(item.price * item.quantity)}`)
        .join('\n');

    return [
        `Order number: ${order.orderNumber}`,
        `Customer: ${order.name}`,
        `Phone: ${order.phone}`,
        `Email: ${order.email}`,
        `Delivery address: ${order.address}, ${order.city}, ${order.province}${order.postalCode ? ` ${order.postalCode}` : ''}`,
        '',
        'Items:',
        items,
        '',
        `Subtotal: ${formatCurrency(order.subtotal)}`,
        `Delivery: ${order.delivery ? formatCurrency(order.delivery) : 'Free'}`,
        `Total payable: ${formatCurrency(order.total)}`,
        'Payment method: Cash on Delivery',
        ...(order.notes ? ['', `Order notes: ${order.notes}`] : [])
    ].join('\n');
}

async function sendOrderEmails(order) {
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const port = Number(process.env.SMTP_PORT || 587);

    if (!host || !user || !pass) {
        throw new Error('SMTP_HOST, SMTP_USER and SMTP_PASS must be configured to send order emails.');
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

    const summary = createOrderSummary(order);
    const from = process.env.EMAIL_FROM || user;
    const messages = [
        {
            from,
            to: order.email,
            subject: `Rinqsy order confirmation — ${order.orderNumber}`,
            text: `Thank you for your order, ${order.name}.\n\n${summary}`
        },
        {
            from,
            to: ADMIN_EMAIL,
            subject: `New Rinqsy COD order — ${order.orderNumber}`,
            text: `A new Cash on Delivery order has been placed.\n\n${summary}`
        }
    ];

    const results = await Promise.allSettled(messages.map(message => transporter.sendMail(message)));
    const emailStatus = {
        customerSent: results[0].status === 'fulfilled',
        adminSent: results[1].status === 'fulfilled'
    };

    results.forEach((result, index) => {
        if (result.status === 'rejected') {
            const recipient = index === 0 ? 'customer' : 'admin';
            const errorCode = result.reason?.code || 'SMTP_SEND_FAILED';
            console.error(`Order ${order.orderNumber}: ${recipient} email failed (${errorCode}).`);
        }
    });

    return emailStatus;
}

module.exports = sendOrderEmails;
