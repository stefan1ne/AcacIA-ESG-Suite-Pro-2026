const mongoose = require("mongoose");
const dotenv = require("dotenv");
const User = require("./models/user.model");
// const connectDB = require("./config/db");

dotenv.config();

// connectDB();

const connectDB = async () => {
  try {
    // Use environment variable or fallback connection string
    // When running locally (outside Docker): use localhost:27017
    // When running in Docker container: use mongo:27017
    const isDocker = process.env.DOCKER_ENV === 'true' || !process.env.MONGO_URI;
    const mongoUri = process.env.MONGO_URI || 
      (isDocker ? 
        "mongodb://adminESG:10C0ll0s0!12@mongo:27017/esg_suite_db?authSource=admin" :
        "mongodb://adminESG:10C0ll0s0!12@localhost:27017/esg_suite_db?authSource=admin");
    
    console.log(`Connecting to MongoDB at: ${mongoUri.replace(/:[^@]*@/, ':****@')}`);
    const conn = await mongoose.connect(mongoUri);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};


const importData = async () => {
  try {
    await connectDB();

    // Create admin user
    const adminUser = new User({
      name: "Stefano Coggiola",
      email: "me@stefanocoggiola.com",
      password: "bingobongo99", // The pre-save hook in the model will hash this
      role: "admin",
      companyName: "ESG Suite Admin",
    });

    await adminUser.save();

    console.log("Admin user created successfully!");
    process.exit();
  } catch (error) {
    console.error(`Error: ${error}`);
    process.exit(1);
  }
};

const destroyData = async () => {
  // Optional: Add logic to remove data if needed
  console.log("Destroy data function not implemented.");
  process.exit();
};

if (process.argv[2] === "-d") {
  destroyData();
} else {
  importData();
}
