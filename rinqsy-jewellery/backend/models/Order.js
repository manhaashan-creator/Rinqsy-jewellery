const mongoose = require('mongoose');

const itemSchema = new mongoose.Schema({
    productId: String,
    name: String,
    quantity: Number,
    price: Number,
    inspectedReturnQuantity: { type: Number, default: 0, min: 0 },
    restockedQuantity: { type: Number, default: 0, min: 0 },
    damagedReturnQuantity: { type: Number, default: 0, min: 0 }
});

const schema = new mongoose.Schema({
    orderNumber: { type: String, unique: true, index: true },
    name: { type: String, required: true },
    phone: { type: String, required: true, match: /^03\d{9}$/ },
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
        match: /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
    },
    province: { type: String, required: true },
    city: { type: String, required: true },
    address: { type: String, required: true },
    postalCode: String,
    notes: String,
    items: [itemSchema],
    subtotal: Number,
    delivery: Number,
    total: Number,
    paymentMethod: { type: String, enum: ['COD'], default: 'COD' },
    paymentStatus: { type: String, enum: ['Pending', 'Paid', 'Not Collected/Failed'], default: 'Pending' },
    inventoryDeducted: { type: Boolean, default: false },
    inventoryRestorationStartedAt: Date,
    inventoryRestoredAt: Date,
    status: {
        type: String,
        enum: ['New Order', 'Order Confirmed', 'Processing', 'Shipped', 'Out for Delivery', 'Delivered', 'Cancelled', 'Returned'],
        default: 'New Order'
    }
}, { timestamps: true });

module.exports = mongoose.model('Order', schema);
