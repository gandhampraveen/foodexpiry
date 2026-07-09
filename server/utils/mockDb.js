const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../mock_db.json');

const readDb = () => {
  if (!fs.existsSync(filePath)) {
    // Initial prepopulated mock data
    const initialData = {
      users: [
        {
          _id: 'demo-user-id',
          username: 'demo',
          // bcrypt hash of 'password'
          password: '$2a$10$78y6hL.0k3d0J3BqK8Tq3uq3hRjQo4O1zJ5e04B9i10Q7WbKz9vKy',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ],
      foods: [
        {
          _id: 'food-1',
          userId: 'demo-user-id',
          barcode: '8901234567890',
          productName: 'Greek Yogurt (Expiring Soon)',
          brand: 'Chobani',
          category: 'Dairy',
          image: '',
          expiryDate: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000).toISOString(),
          scanDate: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          _id: 'food-2',
          userId: 'demo-user-id',
          barcode: '5412345678901',
          productName: 'Almond Milk (Fresh)',
          brand: 'Silk',
          category: 'Dairy Alternative',
          image: '',
          expiryDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          scanDate: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        },
        {
          _id: 'food-3',
          userId: 'demo-user-id',
          barcode: '7623456789012',
          productName: 'Fresh Salmon (Expired)',
          brand: 'Sea Catch',
          category: 'Seafood',
          image: '',
          expiryDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
          scanDate: new Date().toISOString(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        }
      ]
    };
    fs.writeFileSync(filePath, JSON.stringify(initialData, null, 2));
    return initialData;
  }
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content);
  } catch (e) {
    return { users: [], foods: [] };
  }
};

const writeDb = (data) => {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
};

module.exports = { readDb, writeDb };
