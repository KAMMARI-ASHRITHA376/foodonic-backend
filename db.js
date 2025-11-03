// db.js
const mysql = require("mysql2");

const pool = mysql.createPool({
  host: "localhost",         // <-- This is the correct setting
  user: "root",              // <-- You confirmed this
  password: "0712",          // <-- Your password
  database: "foodonic_db",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Export the pool to be used in your server
module.exports = pool;