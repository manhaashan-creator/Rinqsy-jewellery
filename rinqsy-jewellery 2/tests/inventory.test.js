const assert = require('node:assert/strict');
const http = require('node:http');
const express = require('express');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { test } = require('node:test');

const databaseUri = process.env.INVENTORY_TEST_MONGODB_URI;
const runIntegration = process.env.RUN_INVENTORY_TESTS === '1' && Boolean(databaseUri);
process.env.JWT_SECRET = 'rinqsy-inventory-integration-test-secret';
for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_FROM']) delete process.env[key];

const Product = require('../backend/models/Product');
const Order = require('../backend/models/Order');
const productsRouter = require('../backend/routes/products');
const ordersRouter = require('../backend/routes/orders');

test('database inventory follows order, cancellation and inspected-return lifecycle', {
    skip: !runIntegration && 'Set RUN_INVENTORY_TESTS=1 and INVENTORY_TEST_MONGODB_URI to run the isolated MongoDB integration test.'
}, async () => {
    assert.equal(new URL(databaseUri).pathname, '/rinqsy_inventory_test', 'Use only the dedicated rinqsy_inventory_test database.');
    const app = express();
    app.use(express.json({ limit: '1mb' }));
    app.use('/api/products', productsRouter);
    app.use('/api/orders', ordersRouter);
    const server = http.createServer(app);
    const productId = `inventory-test-${Date.now()}`;
    const email = `inventory-test-${Date.now()}@example.com`;
    const adminToken = jwt.sign({ id: new mongoose.Types.ObjectId(), role: 'admin' }, process.env.JWT_SECRET);
    let order;

    try {
        await mongoose.connect(databaseUri, { serverSelectionTimeoutMS: 5000 });
        await Product.deleteMany({});
        await Order.deleteMany({});
        await Product.create({
            productId,
            name: 'Inventory Test Item',
            category: 'rings',
            price: 1000,
            image: 'https://example.com/test.jpg',
            stock: 5,
            sortOrder: 999
        });
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const baseUrl = `http://127.0.0.1:${server.address().port}`;
        const request = (url, { admin = false, ...options } = {}) => fetch(`${baseUrl}${url}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                ...(admin ? { Authorization: `Bearer ${adminToken}` } : {}),
                ...options.headers
            }
        });
        const orderPayload = quantity => ({
            name: 'Inventory Test',
            phone: '03000000000',
            email,
            province: 'Sindh',
            city: 'Karachi',
            address: 'Test address',
            items: [{ productId, quantity }],
            subtotal: quantity * 1000,
            total: quantity * 1000 + (quantity * 1000 >= 5000 ? 0 : 250),
            paymentMethod: 'COD'
        });
        const stock = async () => (await Product.findOne({ productId })).stock;

        const placed = await request('/api/orders', {
            method: 'POST',
            body: JSON.stringify(orderPayload(2))
        });
        assert.equal(placed.status, 201);
        const placedResult = await placed.json();
        order = await Order.findOne({ orderNumber: placedResult.orderNumber });
        assert.equal(await stock(), 3);

        const cancelled = await request(`/api/orders/${order.id}/status`, {
            method: 'PATCH',
            admin: true,
            body: JSON.stringify({ status: 'Cancelled' })
        });
        assert.equal(cancelled.status, 200);
        assert.equal(await stock(), 5);
        const cancelledAgain = await request(`/api/orders/${order.id}/status`, {
            method: 'PATCH',
            admin: true,
            body: JSON.stringify({ status: 'Cancelled' })
        });
        assert.equal(cancelledAgain.status, 200);
        assert.equal(await stock(), 5);

        const returned = await request('/api/orders', {
            method: 'POST',
            body: JSON.stringify(orderPayload(2))
        });
        assert.equal(returned.status, 201);
        const returnedResult = await returned.json();
        order = await Order.findOne({ orderNumber: returnedResult.orderNumber });
        const shipped = await request(`/api/orders/${order.id}/status`, {
            method: 'PATCH',
            admin: true,
            body: JSON.stringify({ status: 'Shipped' })
        });
        assert.equal(shipped.status, 200);
        const backwardStatus = await request(`/api/orders/${order.id}/status`, {
            method: 'PATCH',
            admin: true,
            body: JSON.stringify({ status: 'Processing' })
        });
        assert.equal(backwardStatus.status, 400);
        const lateCancellation = await request(`/api/orders/${order.id}/status`, {
            method: 'PATCH',
            admin: true,
            body: JSON.stringify({ status: 'Cancelled' })
        });
        assert.equal(lateCancellation.status, 400);
        assert.equal(await stock(), 3);
        for (const status of ['Delivered', 'Returned']) {
            const updated = await request(`/api/orders/${order.id}/status`, {
                method: 'PATCH',
                admin: true,
                body: JSON.stringify({ status })
            });
            assert.equal(updated.status, 200);
        }

        let expectedStock = 3;
        for (const condition of ['usable', 'damaged']) {
            const inspected = await request(`/api/orders/${order.id}/returns/inspect`, {
                method: 'POST',
                admin: true,
                body: JSON.stringify({ itemId: String(order.items[0].id), quantity: 1, condition })
            });
            assert.equal(inspected.status, 200);
            if (condition === 'usable') expectedStock += 1;
            assert.equal(await stock(), expectedStock);
            order = await Order.findById(order.id);
        }
        assert.equal(order.items[0].restockedQuantity, 1);
        assert.equal(order.items[0].damagedReturnQuantity, 1);

        const insufficient = await request('/api/orders', {
            method: 'POST',
            body: JSON.stringify(orderPayload(5))
        });
        assert.equal(insufficient.status, 409);
        assert.equal(await stock(), 4);

        const unauthorizedStockEdit = await request(`/api/products/${productId}/stock`, {
            method: 'PATCH',
            body: JSON.stringify({ stock: 9 })
        });
        assert.equal(unauthorizedStockEdit.status, 401);
        const stockEdit = await request(`/api/products/${productId}/stock`, {
            method: 'PATCH',
            admin: true,
            body: JSON.stringify({ stock: 9 })
        });
        assert.equal(stockEdit.status, 200);
        assert.equal((await stockEdit.json()).stock, 9);
    } finally {
        await new Promise(resolve => server.close(resolve));
        if (mongoose.connection.readyState) {
            await Order.deleteMany({});
            await Product.deleteMany({});
            await mongoose.disconnect();
        }
    }
});
