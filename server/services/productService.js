// OpenFoodFacts Product Lookup Service
const fetchProductFromAPI = async (barcode) => {
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${barcode}.json`;
    const response = await fetch(url);
    if (!response.ok) {
      return null;
    }
    const data = await response.json();

    if (data.status === 1 && data.product) {
      const p = data.product;
      return {
        productName: p.product_name || p.product_name_en || p.generic_name || 'Unknown Product',
        brand: p.brands ? p.brands.split(',')[0].trim() : 'Unknown Brand',
        category: p.categories ? p.categories.split(',')[0].trim() : 'General Food',
        image: p.image_url || p.image_front_url || p.image_front_small_url || '',
      };
    }
    return null;
  } catch (error) {
    console.error('Error fetching from OpenFoodFacts:', error.message);
    return null;
  }
};

module.exports = { fetchProductFromAPI };
