const Food = require('../models/Food');
const { fetchProductFromAPI } = require('../services/productService');
const { readDb, writeDb } = require('../utils/mockDb');

// Helper to calculate days remaining
const calculateDaysRemaining = (expiryDate) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiry = new Date(expiryDate);
  expiry.setHours(0, 0, 0, 0);

  const timeDiff = expiry.getTime() - today.getTime();
  const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24));
  return daysDiff;
};

// Helper to calculate status
const calculateStatus = (daysRemaining) => {
  if (daysRemaining < 0) return 'Expired';
  if (daysRemaining <= 2) return 'Expiring Soon';
  return 'Fresh';
};

// @desc    Get all foods for logged-in user
// @route   GET /api/foods
// @access  Private
const getFoods = async (req, res) => {
  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const userFoods = db.foods.filter((f) => String(f.userId) === String(req.user.id));
      
      const processedFoods = userFoods.map((food) => {
        const daysRemaining = calculateDaysRemaining(food.expiryDate);
        const status = calculateStatus(daysRemaining);
        return {
          ...food,
          daysRemaining,
          status,
        };
      });

      // Sort by expiry date ascending
      processedFoods.sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));

      return res.json(processedFoods);
    } catch (e) {
      console.error('Fallback getFoods error:', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    const foods = await Food.find({ userId: req.user.id }).sort({ expiryDate: 1 });

    const processedFoods = foods.map((food) => {
      const daysRemaining = calculateDaysRemaining(food.expiryDate);
      const status = calculateStatus(daysRemaining);
      return {
        ...food.toObject(),
        daysRemaining,
        status,
      };
    });

    res.json(processedFoods);
  } catch (error) {
    console.error('Error fetching foods:', error);
    res.status(500).json({ error: 'Server error fetching foods' });
  }
};

// @desc    Get a single food item
// @route   GET /api/foods/:id
// @access  Private
const getFoodById = async (req, res) => {
  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const food = db.foods.find((f) => String(f._id) === String(req.params.id) && String(f.userId) === String(req.user.id));

      if (!food) {
        return res.status(404).json({ error: 'Food item not found' });
      }

      const daysRemaining = calculateDaysRemaining(food.expiryDate);
      const status = calculateStatus(daysRemaining);

      return res.json({
        ...food,
        daysRemaining,
        status,
      });
    } catch (e) {
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    const food = await Food.findOne({ _id: req.params.id, userId: req.user.id });

    if (!food) {
      return res.status(404).json({ error: 'Food item not found' });
    }

    const daysRemaining = calculateDaysRemaining(food.expiryDate);
    const status = calculateStatus(daysRemaining);

    res.json({
      ...food.toObject(),
      daysRemaining,
      status,
    });
  } catch (error) {
    console.error('Error fetching food item:', error);
    res.status(500).json({ error: 'Server error fetching food item' });
  }
};

// @desc    Add a new food item
// @route   POST /api/foods
// @access  Private
const addFood = async (req, res) => {
  const { barcode, productName, brand, category, image, expiryDate } = req.body;

  if (!barcode || !productName || !expiryDate) {
    return res.status(400).json({ error: 'Barcode, product name, and expiry date are required' });
  }

  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const newFood = {
        _id: 'food-' + Date.now(),
        userId: req.user.id,
        barcode,
        productName,
        brand: brand || '',
        category: category || '',
        image: image || '',
        expiryDate: new Date(expiryDate).toISOString(),
        scanDate: new Date().toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      db.foods.push(newFood);
      writeDb(db);

      const daysRemaining = calculateDaysRemaining(newFood.expiryDate);
      const status = calculateStatus(daysRemaining);

      return res.status(201).json({
        ...newFood,
        daysRemaining,
        status,
      });
    } catch (e) {
      console.error('Fallback addFood error:', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    const food = await Food.create({
      userId: req.user.id,
      barcode,
      productName,
      brand: brand || '',
      category: category || '',
      image: image || '',
      expiryDate: new Date(expiryDate),
      scanDate: new Date(),
    });

    const daysRemaining = calculateDaysRemaining(food.expiryDate);
    const status = calculateStatus(daysRemaining);

    res.status(201).json({
      ...food.toObject(),
      daysRemaining,
      status,
    });
  } catch (error) {
    console.error('Error adding food item:', error);
    res.status(500).json({ error: 'Server error adding food item' });
  }
};

// @desc    Update a food item
// @route   PUT /api/foods/:id
// @access  Private
const updateFood = async (req, res) => {
  const { productName, expiryDate, brand, category, image } = req.body;

  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const foodIndex = db.foods.findIndex((f) => String(f._id) === String(req.params.id) && String(f.userId) === String(req.user.id));

      if (foodIndex === -1) {
        return res.status(404).json({ error: 'Food item not found' });
      }

      const food = db.foods[foodIndex];
      if (productName !== undefined) food.productName = productName;
      if (expiryDate !== undefined) food.expiryDate = new Date(expiryDate).toISOString();
      if (brand !== undefined) food.brand = brand;
      if (category !== undefined) food.category = category;
      if (image !== undefined) food.image = image;
      food.updatedAt = new Date().toISOString();

      db.foods[foodIndex] = food;
      writeDb(db);

      const daysRemaining = calculateDaysRemaining(food.expiryDate);
      const status = calculateStatus(daysRemaining);

      return res.json({
        ...food,
        daysRemaining,
        status,
      });
    } catch (e) {
      console.error('Fallback updateFood error:', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    let food = await Food.findOne({ _id: req.params.id, userId: req.user.id });

    if (!food) {
      return res.status(404).json({ error: 'Food item not found' });
    }

    // Update fields
    if (productName !== undefined) food.productName = productName;
    if (expiryDate !== undefined) food.expiryDate = new Date(expiryDate);
    if (brand !== undefined) food.brand = brand;
    if (category !== undefined) food.category = category;
    if (image !== undefined) food.image = image;

    await food.save();

    const daysRemaining = calculateDaysRemaining(food.expiryDate);
    const status = calculateStatus(daysRemaining);

    res.json({
      ...food.toObject(),
      daysRemaining,
      status,
    });
  } catch (error) {
    console.error('Error updating food item:', error);
    res.status(500).json({ error: 'Server error updating food item' });
  }
};

// @desc    Delete a food item
// @route   DELETE /api/foods/:id
// @access  Private
const deleteFood = async (req, res) => {
  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const foodIndex = db.foods.findIndex((f) => String(f._id) === String(req.params.id) && String(f.userId) === String(req.user.id));

      if (foodIndex === -1) {
        return res.status(404).json({ error: 'Food item not found' });
      }

      db.foods.splice(foodIndex, 1);
      writeDb(db);

      return res.json({ message: 'Food item removed successfully' });
    } catch (e) {
      console.error('Fallback deleteFood error:', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    const food = await Food.findOneAndDelete({ _id: req.params.id, userId: req.user.id });

    if (!food) {
      return res.status(404).json({ error: 'Food item not found' });
    }

    res.json({ message: 'Food item removed successfully' });
  } catch (error) {
    console.error('Error deleting food item:', error);
    res.status(500).json({ error: 'Server error deleting food item' });
  }
};

// @desc    Delete all expired food items for user
// @route   DELETE /api/foods/expired
// @access  Private
const deleteExpiredFoods = async (req, res) => {
  // FALLBACK MODE
  if (global.dbFallback) {
    try {
      const db = readDb();
      const today = new Date();
      today.setHours(23, 59, 59, 999);

      const beforeLength = db.foods.length;
      
      // Keep only foods that are NOT owned by the user OR are not expired
      db.foods = db.foods.filter((f) => {
        const isUserItem = String(f.userId) === String(req.user.id);
        const isExpired = new Date(f.expiryDate) <= today;
        return !(isUserItem && isExpired);
      });

      const deletedCount = beforeLength - db.foods.length;
      writeDb(db);

      return res.json({
        message: 'All expired food items removed successfully',
        deletedCount,
      });
    } catch (e) {
      console.error('Fallback deleteExpired error:', e);
      return res.status(500).json({ error: 'Server error' });
    }
  }

  // MONGO MODE
  try {
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    const result = await Food.deleteMany({
      userId: req.user.id,
      expiryDate: { $lte: today },
    });

    res.json({
      message: 'All expired food items removed successfully',
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error('Error deleting expired foods:', error);
    res.status(500).json({ error: 'Server error deleting expired foods' });
  }
};

// @desc    Lookup barcode via external API
// @route   GET /api/foods/lookup/:barcode
// @access  Private
const lookupBarcode = async (req, res) => {
  const { barcode } = req.params;

  try {
    const product = await fetchProductFromAPI(barcode);
    if (product) {
      res.json({ found: true, product });
    } else {
      res.json({ found: false, message: 'Product not found in public library' });
    }
  } catch (error) {
    console.error('Error looking up barcode:', error);
    res.status(500).json({ error: 'Server error during barcode lookup' });
  }
};

module.exports = {
  getFoods,
  getFoodById,
  addFood,
  updateFood,
  deleteFood,
  deleteExpiredFoods,
  lookupBarcode,
};
