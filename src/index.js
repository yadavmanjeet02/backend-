// Must stay the FIRST import so .env is loaded before any other file reads process.env
import "dotenv/config"
import connectDB from "./db/index.js";
import { app } from "./app.js";

connectDB()
.then(()=>{
    const server = app.listen(process.env.PORT||8000,()=>{
        console.log(`server is running at port: ${process.env.PORT||8000}`)
    });

    server.on("error",(error)=>{
        console.log("Server error:",error.message)
        process.exit(1)
    })
})

.catch((err)=>{
    console.log("MongoDb connection failed",err)
})