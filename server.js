const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const dotenv = require('dotenv');
const fs = require('fs');

dotenv.config();

// Helper to calculate expiry date string (YYYY-MM-DD)
function getExpiryDateString(shelfLifeDays) {
  const date = new Date();
  date.setDate(date.getDate() + shelfLifeDays);
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// Clean old database if exists to ensure schema is correct
if (fs.existsSync('./food_inventory.db')) {
  try {
    fs.unlinkSync('./food_inventory.db');
    console.log('Cleaned old database file');
  } catch (err) {
    console.warn('Failed to delete old database:', err.message);
  }
}

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

// Middleware
app.use(cors());
app.use(express.json());

// Database setup
const db = new sqlite3.Database('./food_inventory.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to SQLite database');
    initializeDatabase();
  }
});

// Initialize database tables
function initializeDatabase() {
  // Users table
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Food items table (REMOVED UNIQUE FROM BARCODE)
  db.run(`
    CREATE TABLE IF NOT EXISTS food_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      barcode TEXT NOT NULL,
      expiry_date TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )
  `);

  // Product Library table for auto-lookup
  db.run(`
    CREATE TABLE IF NOT EXISTS product_library (
      barcode TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      shelf_life_days INTEGER NOT NULL
    )
  `, (err) => {
    if (!err) {
      // Prepopulate Product Library
      const libraryItems = [
        { barcode: '8901234567890', name: 'Greek Yogurt (Expiring Soon)', shelf_life_days: 1 },
        { barcode: '5412345678901', name: 'Almond Milk (Fresh)', shelf_life_days: 5 },
        { barcode: '7623456789012', name: 'Fresh Salmon (Expired)', shelf_life_days: -1 },
        { barcode: '6034567890123', name: 'Organic Eggs', shelf_life_days: 14 },
        { barcode: '8145678901234', name: 'Sourdough Bread (Expiring in 2 days)', shelf_life_days: 2 },
        { barcode: '9256789012345', name: 'Cheddar Cheese', shelf_life_days: 30 },
        { barcode: '12345', name: 'Expired Milk', shelf_life_days: -2 }
      ];

      libraryItems.forEach(item => {
        db.run(
          'INSERT OR IGNORE INTO product_library (barcode, name, shelf_life_days) VALUES (?, ?, ?)',
          [item.barcode, item.name, item.shelf_life_days]
        );
      });
    }
  });

  // Insert demo user if not exists
  const demoPassword = bcrypt.hashSync('password', 10);
  db.get('SELECT * FROM users WHERE username = ?', ['demo'], (err, row) => {
    if (!row) {
      db.run('INSERT INTO users (username, password) VALUES (?, ?)', ['demo', demoPassword], (err) => {
        if (!err) {
          console.log('Demo user created');
          // Insert demo food items
          insertDemoItems();
        }
      });
    }
  });
}

// Insert demo food items
function insertDemoItems() {
  const items = [
    { name: 'Greek Yogurt (Expiring Soon)', barcode: '8901234567890', expiry: getExpiryDateString(1) },
    { name: 'Almond Milk (Fresh)', barcode: '5412345678901', expiry: getExpiryDateString(5) },
    { name: 'Fresh Salmon (Expired)', barcode: '7623456789012', expiry: getExpiryDateString(-1) },
    { name: 'Organic Eggs', barcode: '6034567890123', expiry: getExpiryDateString(14) },
    { name: 'Sourdough Bread (Expiring in 2 days)', barcode: '8145678901234', expiry: getExpiryDateString(2) },
    { name: 'Cheddar Cheese', barcode: '9256789012345', expiry: getExpiryDateString(30) },
  ];

  db.get('SELECT id FROM users WHERE username = ?', ['demo'], (err, user) => {
    if (user) {
      items.forEach(item => {
        db.run(
          'INSERT INTO food_items (user_id, name, barcode, expiry_date) VALUES (?, ?, ?, ?)',
          [user.id, item.name, item.barcode, item.expiry]
        );
      });
      console.log('Demo food items inserted');
    }
  });
}

// JWT Authentication middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token.' });
    }
    req.user = user;
    next();
  });
}

// ============ ROUTES ============

// Register
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  
  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  try {
    const hashedPassword = bcrypt.hashSync(password, 10);
    db.run('INSERT INTO users (username, password) VALUES (?, ?)', [username, hashedPassword], function(err) {
      if (err) {
        if (err.message.includes('UNIQUE')) {
          return res.status(400).json({ error: 'Username already exists' });
        }
        return res.status(500).json({ error: 'Database error' });
      }
      res.status(201).json({ message: 'User created successfully' });
    });
  } catch (error) {
    res.status(500).json({ error: 'Server error' });
  }
});

// Login
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Username and password required' });
  }

  db.get('SELECT * FROM users WHERE username = ?', [username], (err, user) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const validPassword = bcrypt.compareSync(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: { id: user.id, username: user.username }
    });
  });
});

// Get all food items for authenticated user
app.get('/api/food-items', authenticateToken, (req, res) => {
  const userId = req.user.id;

  db.all('SELECT * FROM food_items WHERE user_id = ? ORDER BY expiry_date ASC', [userId], (err, items) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    // Calculate days until expiry
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const itemsWithDays = items.map(item => {
      const expiry = new Date(item.expiry_date);
      expiry.setHours(0, 0, 0, 0);
      const daysUntil = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
      return { ...item, daysUntil };
    });

    res.json(itemsWithDays);
  });
});

// Add new food item
app.post('/api/food-items', authenticateToken, (req, res) => {
  const { name, barcode, expiry_date } = req.body;
  const userId = req.user.id;

  if (!name || !barcode || !expiry_date) {
    return res.status(400).json({ error: 'Name, barcode, and expiry date required' });
  }

  db.run(
    'INSERT INTO food_items (user_id, name, barcode, expiry_date) VALUES (?, ?, ?, ?)',
    [userId, name, barcode, expiry_date],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Database error: ' + err.message });
      }

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const expiry = new Date(expiry_date);
      expiry.setHours(0, 0, 0, 0);
      const daysUntil = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));

      // Learn this barcode for the product library
      db.run(
        'INSERT OR IGNORE INTO product_library (barcode, name, shelf_life_days) VALUES (?, ?, ?)',
        [barcode, name, daysUntil > 0 ? daysUntil : 7]
      );

      res.status(201).json({
        id: this.lastID,
        name,
        barcode,
        expiry_date,
        daysUntil
      });
    }
  );
});

// Scan barcode and automatically add to inventory
app.post('/api/food-items/scan', authenticateToken, (req, res) => {
  const { barcode } = req.body;
  const userId = req.user.id;

  if (!barcode) {
    return res.status(400).json({ error: 'Barcode is required' });
  }

  // Look up in product library
  db.get('SELECT * FROM product_library WHERE barcode = ?', [barcode], (err, product) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }

    if (!product) {
      // Product unknown
      return res.json({ added: false, barcode, message: 'Product unknown. Please enter details manually.' });
    }

    // Product found! Calculate expiry date (today + shelf_life_days)
    const expiryDate = getExpiryDateString(product.shelf_life_days);

    db.run(
      'INSERT INTO food_items (user_id, name, barcode, expiry_date) VALUES (?, ?, ?, ?)',
      [userId, product.name, barcode, expiryDate],
      function(insertErr) {
        if (insertErr) {
          return res.status(500).json({ error: 'Database error: ' + insertErr.message });
        }

        // Calculate daysUntil
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const expiry = new Date(expiryDate);
        expiry.setHours(0, 0, 0, 0);
        const daysUntil = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));

        res.status(201).json({
          added: true,
          item: {
            id: this.lastID,
            name: product.name,
            barcode: barcode,
            expiry_date: expiryDate,
            daysUntil: daysUntil
          }
        });
      }
    );
  });
});

// Update food item
app.put('/api/food-items/:id', authenticateToken, (req, res) => {
  const { name, barcode, expiry_date } = req.body;
  const itemId = req.params.id;
  const userId = req.user.id;

  if (!name || !barcode || !expiry_date) {
    return res.status(400).json({ error: 'Name, barcode, and expiry date required' });
  }

  db.run(
    'UPDATE food_items SET name = ?, barcode = ?, expiry_date = ? WHERE id = ? AND user_id = ?',
    [name, barcode, expiry_date, itemId, userId],
    function(err) {
      if (err) {
        return res.status(500).json({ error: 'Database error' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: 'Item not found' });
      }
      res.json({ message: 'Item updated successfully' });
    }
  );
});

// Delete food item
app.delete('/api/food-items/:id', authenticateToken, (req, res) => {
  const itemId = req.params.id;
  const userId = req.user.id;

  db.run('DELETE FROM food_items WHERE id = ? AND user_id = ?', [itemId, userId], function(err) {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: 'Item not found' });
    }
    res.json({ message: 'Item deleted successfully' });
  });
});

// Get food items by barcode
app.get('/api/food-items/barcode/:barcode', authenticateToken, (req, res) => {
  const barcode = req.params.barcode;
  const userId = req.user.id;

  db.get('SELECT * FROM food_items WHERE barcode = ? AND user_id = ?', [barcode, userId], (err, item) => {
    if (err) {
      return res.status(500).json({ error: 'Database error' });
    }
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const expiry = new Date(item.expiry_date);
    expiry.setHours(0, 0, 0, 0);
    const daysUntil = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
    res.json({ ...item, daysUntil });
  });
});

// Serve React build in production from react-frontend/build
const path = require('path');
const buildPath = path.join(__dirname, 'react-frontend', 'build');
app.use(express.static(buildPath));
app.get('*', (req, res) => {
  // If request starts with /api, skip and let API handle it
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
  res.sendFile(path.join(buildPath, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});