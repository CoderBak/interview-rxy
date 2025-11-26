const mongoose = require('mongoose');
const config = require('./config');

const connectDB = async () => {
  try {
    // Get MongoDB version to determine supported features
    const mongoVersion = mongoose.version ? parseFloat(mongoose.version.split('.')[0]) : 0;
    
    // Enhanced connection options for better performance
    const enhancedOptions = {
      ...config.database.options,
      // Connection pooling
      maxPoolSize: 10, // Maximum number of sockets the MongoDB driver will keep open
      minPoolSize: 2,  // Minimum number of sockets to keep open
      serverSelectionTimeoutMS: 5000, // How long to retry server selection
      socketTimeoutMS: 45000, // How long a socket stays open
      family: 4, // Use IPv4, skip trying IPv6
      // Performance options
      retryWrites: true,
      w: 'majority',
      // Buffering
      bufferCommands: false, // Disable buffering for better error handling
      autoIndex: process.env.NODE_ENV !== 'production', // Only autoindex in dev
    };
    
    // Add compression only if MongoDB supports it (version 4.2+)
    // Commenting out compression as it may not be supported by all MongoDB versions
    // if (mongoVersion >= 6) {
    //   enhancedOptions.compression = { compressors: ['zlib'] };
    // }

    const conn = await mongoose.connect(config.database.uri, enhancedOptions);

    // Monitor connection events
    mongoose.connection.on('connected', () => {
      console.log('Mongoose connected to MongoDB');
    });

    mongoose.connection.on('error', (err) => {
      console.error('Mongoose connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.log('Mongoose disconnected');
    });

    // Graceful shutdown
    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      console.log('Mongoose connection closed through app termination');
      process.exit(0);
    });

    console.log(`MongoDB Connected: ${conn.connection.host} with pool size: ${enhancedOptions.maxPoolSize}`);
    return conn;
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
