const mongoose = require('mongoose');

// Get database access URI from .env file
const dbURL = process.env.ATLAS_URI;
console.log("Database URL:", dbURL);

// Define schema used for all user info
const userSchema = new mongoose.Schema( {
  name: { type:String, required:true },
  email: { type:String, required:true, unique:true },
  password: { type:String, required:true },
  salt: { type:String, required:true }
} );

const User = mongoose.model('User', userSchema);


// Define schema used for all user commitments
const commitmentSchema = new mongoose.Schema( {
  title: { type:String, required:true },
  type: { type:String, required:true },
  startTime: { type:Date, required:true },
  endTime: { type:Date, required:true },
  userId: { type:mongoose.Schema.Types.ObjectId, required:true } 
} );

const Commitment = mongoose.model('Commitment', commitmentSchema);


async function connectToDB() {
  try {
    await mongoose.connect(dbURL);
    console.log('Connected to MongoDB via Mongoose');
    global.Models = { User, Commitment };

    // Export the model
    return { User, Commitment }; 
  } catch (error) {
    console.error('Error connecting to MongoDB:', error);
    throw error;
  }
}

module.exports = {
  connectToDB
};
