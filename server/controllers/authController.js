const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { readDb, writeDb } = require('../utils/mockDb');

// Generate JWT token helper
const generateToken = (id, username) => {
  return jwt.sign(
    { id, username },
    process.env.JWT_SECRET || 'supersecretjwtkey12345!',
    { expiresIn: '30d' }
  );
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const registerUser = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Please enter all fields' });
  }

  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const userExists = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());
      if (userExists) {
        return res.status(400).json({ error: 'Username already exists' });
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const newUser = {
        _id: 'user-' + Date.now(),
        username: username.toLowerCase(),
        password: hashedPassword,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      db.users.push(newUser);
      writeDb(db);

      return res.status(201).json({
        token: generateToken(newUser._id, newUser.username),
        user: {
          id: newUser._id,
          username: newUser.username,
        },
      });
    } catch (e) {
      console.error('Fallback register error:', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    const userExists = await User.findOne({ username });
    if (userExists) {
      return res.status(400).json({ error: 'Username already exists' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      username,
      password: hashedPassword,
    });

    if (user) {
      res.status(201).json({
        token: generateToken(user._id, user.username),
        user: {
          id: user._id,
          username: user.username,
        },
      });
    } else {
      res.status(400).json({ error: 'Invalid user data' });
    }
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Server error during registration' });
  }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ error: 'Please enter all fields' });
  }

  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const user = db.users.find(u => u.username.toLowerCase() === username.toLowerCase());

      if (user && (await bcrypt.compare(password, user.password))) {
        return res.json({
          token: generateToken(user._id, user.username),
          user: {
            id: user._id,
            username: user.username,
          },
        });
      } else {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
    } catch (e) {
      console.error('Fallback login error:', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    const user = await User.findOne({ username });

    if (user && (await bcrypt.compare(password, user.password))) {
      res.json({
        token: generateToken(user._id, user.username),
        user: {
          id: user._id,
          username: user.username,
        },
      });
    } else {
      res.status(401).json({ error: 'Invalid credentials' });
    }
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Server error during login' });
  }
};

module.exports = {
  registerUser,
  loginUser,
};
