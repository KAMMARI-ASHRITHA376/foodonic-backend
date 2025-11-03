// server.js
const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const pool = require("./db"); // Import your database connection

const app = express();
const port = 3001;

// Middleware
app.use(cors()); // Allow requests from any origin
app.use(express.json()); // Parse incoming JSON bodies

// ===================================
// API ENDPOINTS
// ===================================

// --- USER ENDPOINTS ---

// POST: Create a new user (Sign Up)
app.post("/api/users/signup", async (req, res) => {
  try {
    const { first_name, last_name, email, phn_no, address, city, state, pincode, password } = req.body;

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(password, salt);

    const sql = "INSERT INTO Users (first_name, last_name, email, phn_no, address, city, state, pincode, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
    
    const [result] = await pool.promise().query(sql, [first_name, last_name, email, phn_no, address, city, state, pincode, password_hash]);
    
    res.status(201).json({ message: "User created successfully", userId: result.insertId });
  } catch (err) {
    console.error(err);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ error: "Email or phone number already exists." });
    }
    res.status(500).json({ error: "Database server error" });
  }
});

// --- RESTAURANT & MENU ENDPOINTS ---

// GET: Get all restaurants
app.get("/api/restaurants", async (req, res) => {
  try {
    const sql = "SELECT * FROM Restaurants WHERE availability_status = 'Open'";
    const [results] = await pool.promise().query(sql);
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database server error" });
  }
});

// GET: Get all menu items for a specific restaurant
app.get("/api/restaurants/:id/menu", async (req, res) => {
  try {
    const { id } = req.params;
    const sql = "SELECT * FROM MenuItems WHERE restaurant_id = ? AND item_availability = TRUE";
    const [results] = await pool.promise().query(sql, [id]);
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database server error" });
  }
});

// --- NEW ENDPOINT ---
// GET: Get ALL menu items (for your Menu.tsx page)
app.get("/api/menu", async (req, res) => {
  try {
    const sql = "SELECT * FROM MenuItems WHERE item_availability = TRUE";
    const [results] = await pool.promise().query(sql);
    res.json(results);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Database server error" });
  }
});


// --- ORDER ENDPOINTS (Complex Example) ---

// POST: Create a new order (This uses a transaction)
app.post("/api/orders", async (req, res) => {
  // Get all the data from the request body
  const { user_id, restaurant_id, total_amount, delivery_address, items, payment_method } = req.body;

  // 'items' should be an array like:
  // [ { item_id: 1, quantity: 2, price_at_order: 329.00 }, { item_id: 3, quantity: 1, price_at_order: 449.00 } ]

  if (!items || items.length === 0) {
    return res.status(400).json({ error: "Order must contain at least one item." });
  }

  // Get a connection from the pool for a transaction
  let connection;
  try {
    connection = await pool.promise().getConnection();
    await connection.beginTransaction();

    // 1. Insert into Orders table
    const orderSql = "INSERT INTO Orders (user_id, restaurant_id, total_amount) VALUES (?, ?, ?)";
    const [orderResult] = await connection.query(orderSql, [user_id, restaurant_id, total_amount]);
    const newOrderId = orderResult.insertId;

    // 2. Insert into OrderItems table (looping over items)
    const orderItemsSql = "INSERT INTO OrderItems (order_id, item_id, quantity, price_at_order) VALUES ?";
    const orderItemsValues = items.map(item => [newOrderId, item.item_id, item.quantity, item.price_at_order]);
    
    await connection.query(orderItemsSql, [orderItemsValues]);
    
    // 3. Insert into Deliveries table
    const deliverySql = "INSERT INTO Deliveries (order_id, delivery_address) VALUES (?, ?)";
    await connection.query(deliverySql, [newOrderId, delivery_address]);

    // 4. --- UPDATED: Insert into Payments table ---
    const paymentSql = "INSERT INTO Payments (order_id, payment_method, payment_status, transaction_id) VALUES (?, ?, ?, ?)";
    // We'll generate a dummy transaction_id for this example
    const dummyTransactionId = `txn_${Date.now()}`;
    await connection.query(paymentSql, [newOrderId, payment_method, 'Completed', dummyTransactionId]);

    // If all queries succeed, commit the transaction
    await connection.commit();
    res.status(201).json({ message: "Order placed successfully!", orderId: newOrderId });

  } catch (err) {
    // If any query fails, roll back the transaction
    if (connection) await connection.rollback();
    console.error(err);
    res.status(500).json({ error: "Failed to place order." });
  } finally {
    // Always release the connection back to the pool
    if (connection) connection.release();
  }
});

// --- Start the server ---
app.listen(port, () => {
  console.log(`Backend API server running at http://localhost:${port}`);
});