const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const {
  getFoods,
  getFoodById,
  addFood,
  updateFood,
  deleteFood,
  deleteExpiredFoods,
  lookupBarcode,
} = require('../controllers/foodController');

// All food routes require authentication
router.use(protect);

router.route('/')
  .get(getFoods)
  .post(addFood);

router.route('/expired')
  .delete(deleteExpiredFoods);

router.route('/lookup/:barcode')
  .get(lookupBarcode);

router.route('/:id')
  .get(getFoodById)
  .put(updateFood)
  .delete(deleteFood);

module.exports = router;
