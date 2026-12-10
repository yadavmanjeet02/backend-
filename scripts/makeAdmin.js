import "dotenv/config"
import mongoose from "mongoose"
import { User } from "../src/models/user.model.js"

// usage: node scripts/makeAdmin.js user@example.com
const email = process.argv[2]?.trim().toLowerCase()

if(!email){
    console.log("Usage: node scripts/makeAdmin.js <email>")
    process.exit(1)
}

if(!process.env.MONGODB_URI){
    console.log("MONGODB_URI is not set in the .env file")
    process.exit(1)
}

try {
    await mongoose.connect(process.env.MONGODB_URI)

    const user = await User.findOneAndUpdate(
        { email },
        { $set:{ role:"admin" } },
        { returnDocument:"after" }
    )

    if(!user){
        console.log(`No user found with email: ${email}`)
        process.exitCode = 1
    } else {
        console.log(`${user.email} (${user.username}) is now an admin`)
    }
} catch (error) {
    console.log("Failed:",error.message)
    process.exitCode = 1
} finally {
    await mongoose.disconnect()
}