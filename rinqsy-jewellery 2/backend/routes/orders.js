const router = require('express').Router();
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const auth = require('../middleware/auth');
const sendOrderEmails = require('../services/order-email');
const { ensureCatalogSeeded } = require('../services/catalog');

const orderStatuses = [
    'New Order',
    'Order Confirmed',
    'Processing',
    'Shipped',
    'Out for Delivery',
    'Delivered',
    'Cancelled',
    'Returned'
];
const shippedStatuses = ['Shipped', 'Out for Delivery', 'Delivered', 'Returned'];
const statusRank = {
    'New Order': 0,
    'Order Confirmed': 1,
    Processing: 2,
    Shipped: 3,
    'Out for Delivery': 4,
    Delivered: 5,
    Returned: 6
};

async function restoreOrderStock(order) {
    const quantities = new Map();
    for (const item of order.items) {
        quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    }

    await Product.bulkWrite([...quantities].map(([productId, quantity]) => ({
        updateOne: {
            filter: { productId },
            update: { $inc: { stock: quantity } }
        }
    })));
}

router.post('/', async (req, res) => {
    const body = req.body || {};
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const province = String(body.province || '').trim();
    const city = String(body.city || '').trim();
    const address = String(body.address || '').trim();

    if (!name || !phone || !email || !province || !city || !address ||
        !Array.isArray(body.items) || !body.items.length) {
        return res.status(400).json({ message: 'Please complete all required delivery details, including your email address.' });
    }
    if (!/^03\d{9}$/.test(phone)) {
        return res.status(400).json({ message: 'Please enter an 11-digit Pakistani mobile number beginning with 03.' });
    }
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
        return res.status(400).json({ message: 'Please enter a valid email address.' });
    }
    if (body.paymentMethod !== 'COD') {
        return res.status(400).json({ message: 'Cash on Delivery is the only accepted payment method.' });
    }
    if (body.items.length > 50 || body.items.some(item =>
        !item || typeof item.productId !== 'string' || !Number.isInteger(item.quantity) || item.quantity < 1
    )) {
        return res.status(400).json({ message: 'Order items or quantities are invalid.' });
    }

    const requestedQuantities = new Map();
    for (const item of body.items) {
        requestedQuantities.set(item.productId, (requestedQuantities.get(item.productId) || 0) + item.quantity);
    }

    let orderItems;
    let subtotal;
    let delivery;
    try {
        await ensureCatalogSeeded();
        const products = await Product.find({ productId: { $in: [...requestedQuantities.keys()] } }).lean();
        const productById = new Map(products.map(product => [product.productId, product]));
        if (productById.size !== requestedQuantities.size) {
            return res.status(409).json({ message: 'One or more products are no longer available. Please refresh your cart.' });
        }

        orderItems = [...requestedQuantities].map(([productId, quantity]) => {
            const product = productById.get(productId);
            return { productId, name: product.name, quantity, price: product.price };
        });
        subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
        delivery = subtotal >= 5000 ? 0 : (subtotal > 0 ? 250 : 0);
        if (!Number.isFinite(Number(body.subtotal)) || Number(body.subtotal) !== subtotal ||
            Number(body.total) !== subtotal + delivery) {
            return res.status(400).json({ message: 'Prices or totals have changed. Please refresh your cart before placing the order.' });
        }
    } catch (error) {
        console.error(`Order inventory could not be checked: ${error.message}`);
        return res.status(503).json({ message: 'Live inventory is temporarily unavailable. Please try again.' });
    }

    const deductions = [];
    try {
        for (const item of orderItems) {
            const product = await Product.findOneAndUpdate(
                { productId: item.productId, stock: { $gte: item.quantity } },
                { $inc: { stock: -item.quantity } },
                { returnDocument: 'after' }
            );
            if (!product) {
                await restoreOrderStock({ items: deductions });
                return res.status(409).json({
                    message: `${item.name} does not have enough stock for this order. Please update your cart.`
                });
            }
            deductions.push(item);
        }
    } catch (error) {
        try {
            if (deductions.length) await restoreOrderStock({ items: deductions });
        } catch (restoreError) {
            console.error(`Stock rollback failed after reservation error: ${restoreError.message}`);
        }
        console.error(`Order inventory reservation failed: ${error.message}`);
        return res.status(503).json({ message: 'Inventory could not be reserved. Please try again.' });
    }

    let order;
    try {
        order = await Order.create({
            name,
            phone,
            email,
            province,
            city,
            address,
            postalCode: String(body.postalCode || '').trim(),
            notes: String(body.notes || '').trim(),
            items: orderItems,
            subtotal,
            delivery,
            total: subtotal + delivery,
            paymentMethod: 'COD',
            inventoryDeducted: true,
            orderNumber: `RNQ-${Date.now().toString(36).toUpperCase()}`
        });
    } catch (error) {
        try {
            await restoreOrderStock({ items: deductions });
        } catch (restoreError) {
            console.error(`Stock rollback failed after order-save error: ${restoreError.message}`);
        }
        console.error('Order could not be saved:', error.message);
        return res.status(500).json({ message: 'We could not place your order. Please try again.' });
    }

    let emailStatus;
    try {
        emailStatus = await sendOrderEmails(order);
    } catch (error) {
        console.error(`Order ${order.orderNumber} was saved, but email setup failed: ${error.message}`);
        emailStatus = { customerSent: false, adminSent: false };
    }

    return res.status(201).json({ orderNumber: order.orderNumber, emailStatus });
});

router.get('/admin', auth(['admin']), async (req, res) => {
    try {
        res.json(await Order.find().sort({ createdAt: -1 }).limit(100).lean());
    } catch {
        res.status(500).json({ message: 'Unable to load orders.' });
    }
});

router.patch('/:id/status', auth(['admin']), async (req, res) => {
    const { status } = req.body || {};
    if (!orderStatuses.includes(status)) {
        return res.status(400).json({ message: 'Invalid order status.' });
    }
    if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(404).json({ message: 'Order not found.' });
    }

    try {
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Order not found.' });
        if (order.status === 'Cancelled' && status !== 'Cancelled') {
            return res.status(400).json({ message: 'Cancelled orders cannot be reopened. Please create a new order.' });
        }
        if (statusRank[status] < statusRank[order.status]) {
            return res.status(400).json({ message: 'Order status cannot move backwards.' });
        }
        if (status === 'Cancelled' && shippedStatuses.includes(order.status)) {
            return res.status(400).json({ message: 'An order cannot be cancelled after it has shipped.' });
        }
        if (status === 'Returned' && !['Delivered', 'Returned'].includes(order.status)) {
            return res.status(400).json({ message: 'Only delivered orders can be marked as returned.' });
        }
        if (order.status === 'Cancelled' && order.inventoryRestoredAt) {
            return res.json(order);
        }

        if (status === 'Cancelled' && order.inventoryDeducted) {
            const startedAt = new Date();
            const claimed = await Order.findOneAndUpdate(
                {
                    _id: order._id,
                    status: order.status,
                    inventoryRestoredAt: { $exists: false },
                    inventoryRestorationStartedAt: { $exists: false }
                },
                { $set: { status: 'Cancelled', inventoryRestorationStartedAt: startedAt } },
                { returnDocument: 'after' }
            );
            if (!claimed) {
                return res.status(409).json({ message: 'This order is already being cancelled. Refresh and try again.' });
            }

            try {
                await restoreOrderStock(claimed);
                const restored = await Order.findOneAndUpdate(
                    { _id: claimed._id, inventoryRestorationStartedAt: startedAt },
                    {
                        $set: { inventoryRestoredAt: new Date() },
                        $unset: { inventoryRestorationStartedAt: 1 }
                    },
                    { returnDocument: 'after' }
                );
                return res.json(restored);
            } catch (error) {
                console.error(`Order ${claimed.orderNumber} was cancelled but inventory restoration failed: ${error.message}`);
                return res.status(500).json({
                    message: 'The order was cancelled, but inventory restoration needs administrator review.'
                });
            }
        }

        const updated = await Order.findOneAndUpdate(
            { _id: order._id, status: order.status },
            { $set: { status } },
            { returnDocument: 'after' }
        );
        if (!updated) return res.status(409).json({ message: 'The order changed. Refresh and try again.' });
        return res.json(updated);
    } catch (error) {
        console.error(`Order status update failed: ${error.message}`);
        return res.status(500).json({ message: 'Unable to update order.' });
    }
});

router.post('/:id/returns/inspect', auth(['admin']), async (req, res) => {
    const { itemId, quantity, condition } = req.body || {};
    if (!mongoose.isValidObjectId(req.params.id) || !mongoose.isValidObjectId(itemId)) {
        return res.status(400).json({ message: 'Order or item identifier is invalid.' });
    }
    if (!Number.isInteger(quantity) || quantity < 1 || !['usable', 'damaged'].includes(condition)) {
        return res.status(400).json({ message: 'Enter a positive whole quantity and select usable or damaged.' });
    }

    try {
        const order = await Order.findById(req.params.id);
        if (!order) return res.status(404).json({ message: 'Order not found.' });
        if (order.status !== 'Returned' || !order.inventoryDeducted) {
            return res.status(400).json({ message: 'Only returned orders with inventory deductions can be inspected.' });
        }
        const item = order.items.id(itemId);
        if (!item) return res.status(404).json({ message: 'Order item not found.' });
        const inspectedQuantity = item.inspectedReturnQuantity || 0;
        if (quantity > item.quantity - inspectedQuantity) {
            return res.status(400).json({ message: 'Inspected return quantity cannot exceed the quantity ordered.' });
        }

        if (condition === 'usable') {
            const productExists = await Product.exists({ productId: item.productId });
            if (!productExists) return res.status(409).json({ message: 'The product is missing from inventory.' });
            await Product.updateOne({ productId: item.productId }, { $inc: { stock: quantity } });
        }

        const counter = condition === 'usable' ? 'restockedQuantity' : 'damagedReturnQuantity';
        const inspected = await Order.findOneAndUpdate(
            {
                _id: order._id,
                status: 'Returned',
                items: { $elemMatch: { _id: item._id, inspectedReturnQuantity: inspectedQuantity } }
            },
            {
                $inc: {
                    'items.$.inspectedReturnQuantity': quantity,
                    [`items.$.${counter}`]: quantity
                }
            },
            { returnDocument: 'after' }
        );
        if (!inspected) {
            if (condition === 'usable') {
                await Product.updateOne({ productId: item.productId }, { $inc: { stock: -quantity } });
            }
            return res.status(409).json({ message: 'This return was updated by another administrator. Refresh and try again.' });
        }
        return res.json(inspected);
    } catch (error) {
        console.error(`Returned inventory inspection failed: ${error.message}`);
        return res.status(500).json({ message: 'Unable to record the return inspection.' });
    }
});

module.exports = router;
