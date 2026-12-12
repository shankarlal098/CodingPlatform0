const express = require('express')
const app = express();
require('dotenv').config();
const main =  require('./config/db')
const cookieParser =  require('cookie-parser');
const authRouter = require("./routes/userAuth");
const redisClient = require('./config/redis');
const problemRouter = require("./routes/problemCreator");
const submitRouter = require("./routes/submit")
const aiRouter = require("./routes/aiChatting")
const videoRouter = require("./routes/videoCreator");
const codeRouter = require("./routes/codeRouter")
const cors = require('cors')
const imageRouter = require("./routes/imageRouter");


if (process.env.RUN_WORKER !== "false") {
  require("./workers/submissionWorker");
}
// console.log("Hello")

// Sirf in websites ka browser hamare API ko cookie ke saath call kar sakta hai.
// Naya frontend URL chahiye to code nahi, .env me CLIENT_URL / FRONTEND_URL set karo.
const allowedOrigins = [
  "http://localhost:5173",   // Vite dev server (npm run dev)
  "http://localhost:8080",   // Docker Compose frontend (nginx)
  "https://full-stack-pro02.vercel.app",
  process.env.CLIENT_URL,
  process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: function (origin, callback) {
      // !origin = browser se nahi aayi request (Postman, curl, server-to-server).
      // CORS sirf browser lagata hai, isliye inhe rokne ka koi fayda nahi.
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Anjaan website: CORS headers nahi bhejenge, browser khud response block kar dega
      console.warn(`[CORS] Blocked origin: ${origin}`);
      return callback(null, false);
    },
    credentials: true,                             
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));




app.use(express.json());
app.use(cookieParser());
app.use('/user',authRouter);
app.use('/problem',problemRouter);
app.use('/submission',submitRouter);
app.use('/ai',aiRouter);
app.use("/video",videoRouter);
app.use("/code",codeRouter);
app.use("/image",imageRouter);







const InitalizeConnection = async ()=> {
    try {

        await main();
        console.log("Mongo Connected");

        await redisClient.connect();
        console.log("Redis Connected");

        app.listen(process.env.PORT, ()=>{
            console.log("Server listening");
        });

    } catch(err){
        console.log(err);
    }
}


InitalizeConnection();

