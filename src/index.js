
const http = require("http");
const dotenv = require("dotenv").config()
const connectDB = require("./config/db")

const app = require("./app")

const PORT = process.env.PORT || 4000

connectDB()

const server = http.createServer(app);

const { initSocket } = require("./socket");

initSocket(server);

server.listen(PORT , ()=> {
    console.log(`Server is running on the Port ${PORT}`)
})