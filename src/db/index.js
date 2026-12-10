import mongoose from "mongoose";

const connectDB = async ()=>{
    try {
        if(!process.env.MONGODB_URI){
            throw new Error("MONGODB_URI is not set in the .env file")
        }
        const connectionInstance =await mongoose.connect(process.env.MONGODB_URI)
        console.log(`\n MongoDB connected !! DB HOST: ${connectionInstance.connection.host} | DB NAME: ${connectionInstance.connection.name}`)
    } catch (error) {
        console.log("MongoDb connection error",error)
        process.exit(1)
        
    }
}

export default connectDB