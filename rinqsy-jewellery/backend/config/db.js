const mongoose = require('mongoose');
async function connectDB() {
    const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/rinqsy_jewellery';

    if (!process.env.MONGODB_URI) {
        console.warn('MONGODB_URI is missing. Using the default local Rinqsy database.');
    }

    await mongoose.connect(uri, {
        serverSelectionTimeoutMS: 5000
    });
    console.log('MongoDB connected');
    return true;
}
module.exports = connectDB;
