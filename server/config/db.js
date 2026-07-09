const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/food_expiry', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      serverSelectionTimeoutMS: 2500, // Timeout after 2.5s to fall back quickly
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    global.dbFallback = false;
  } catch (error) {
    console.warn(`Database connection failed: ${error.message}`);
    console.warn('⚠️ MongoDB not running. Automatically falling back to Local Mock JSON Database Mode so the app runs without MongoDB!');
    global.dbFallback = true;
  }
};

module.exports = connectDB;
