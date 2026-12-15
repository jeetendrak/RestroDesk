import { doc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase/config';
import { handleFirestoreError, OperationType } from '../lib/firebase/errors';
import { generateRandomToken } from '../lib/validation/schemas';
import type { MenuCategory, MenuItem } from '../types';

export const SAMPLE_FOOD_IMAGES = {
  soup: '/src/assets/images/dish_truffle_soup_1797336400711.jpg',
  tikka: '/src/assets/images/dish_paneer_tikka_1797336401738.jpg',
  dal: '/src/assets/images/dish_dal_makhani_1797336400891.jpg',
  biryani: '/src/assets/images/dish_biryani_1797336400716.jpg',
  dessert: '/src/assets/images/dish_dessert_beverage_1797336402306.jpg',
};

export async function seedSampleMenuForRestaurant(restaurantId: string): Promise<void> {
  const now = new Date().toISOString();

  const categories: MenuCategory[] = [
    {
      id: `cat_${generateRandomToken(10)}`,
      restaurantId,
      name: 'Starters',
      description: 'Artisanal small plates and soups to begin your meal.',
      sortOrder: 1,
      isActive: true,
      createdAt: now,
    },
    {
      id: `cat_${generateRandomToken(10)}`,
      restaurantId,
      name: 'Main Course',
      description: 'Slow-simmered house curries and signature mains.',
      sortOrder: 2,
      isActive: true,
      createdAt: now,
    },
    {
      id: `cat_${generateRandomToken(10)}`,
      restaurantId,
      name: 'Indian Breads',
      description: 'Blistered tandoor breads brushed with cultured butter.',
      sortOrder: 3,
      isActive: true,
      createdAt: now,
    },
    {
      id: `cat_${generateRandomToken(10)}`,
      restaurantId,
      name: 'Rice and Biryani',
      description: 'Saffron-infused basmati dum biryanis and aged rice.',
      sortOrder: 4,
      isActive: true,
      createdAt: now,
    },
    {
      id: `cat_${generateRandomToken(10)}`,
      restaurantId,
      name: 'Desserts',
      description: 'Warm cardamom sweets and crafted confections.',
      sortOrder: 5,
      isActive: true,
      createdAt: now,
    },
    {
      id: `cat_${generateRandomToken(10)}`,
      restaurantId,
      name: 'Beverages',
      description: 'Chilled lassi, sparkling infusions, and filter coffee.',
      sortOrder: 6,
      isActive: true,
      createdAt: now,
    },
  ];

  const [starters, mains, breads, rice, desserts, beverages] = categories;

  const items: MenuItem[] = [
    {
      id: `item_${generateRandomToken(10)}`,
      restaurantId,
      categoryId: starters.id,
      name: 'Truffle Wild Mushroom Soup',
      description: 'Velvety roasted mushroom veloute finished with black truffle oil and herb croutons.',
      price: 320,
      imageUrl: SAMPLE_FOOD_IMAGES.soup,
      foodType: 'veg',
      isVeg: true,
      isAvailable: true,
      isBestseller: true,
      isRecommended: true,
      prepTimeMins: 12,
      variants: [
        { id: 'v_reg', name: 'Regular Bowl', priceDelta: 0 },
        { id: 'v_lg', name: 'Sharing Tureen', priceDelta: 180 },
      ],
      addons: [{ id: 'a_bread', name: 'Extra Sourdough Toast', price: 75 }],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `item_${generateRandomToken(10)}`,
      restaurantId,
      categoryId: starters.id,
      name: 'Chargrilled Paneer Tikka',
      description: 'Cottage cheese marinated in hung curd, Kashmiri chili, and roasted cumin with mint chutney.',
      price: 380,
      imageUrl: SAMPLE_FOOD_IMAGES.tikka,
      foodType: 'veg',
      isVeg: true,
      isAvailable: true,
      isBestseller: true,
      isRecommended: false,
      prepTimeMins: 18,
      variants: [
        { id: 'v_6pc', name: '6 Pieces', priceDelta: 0 },
        { id: 'v_10pc', name: '10 Pieces', priceDelta: 190 },
      ],
      addons: [{ id: 'a_mint', name: 'Extra Mint Chutney', price: 30 }],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `item_${generateRandomToken(10)}`,
      restaurantId,
      categoryId: mains.id,
      name: 'Signature Dal Makhani',
      description: '24-hour slow-simmered black urad lentils finished with heirloom tomatoes and white butter.',
      price: 360,
      imageUrl: SAMPLE_FOOD_IMAGES.dal,
      foodType: 'veg',
      isVeg: true,
      isAvailable: true,
      isBestseller: true,
      isRecommended: true,
      prepTimeMins: 15,
      variants: [],
      addons: [{ id: 'a_butter', name: 'Extra White Butter', price: 45 }],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `item_${generateRandomToken(10)}`,
      restaurantId,
      categoryId: breads.id,
      name: 'Roasted Garlic Butter Naan',
      description: 'Hand-stretched leavened flatbread baked crisp in charcoal tandoor.',
      price: 95,
      imageUrl: SAMPLE_FOOD_IMAGES.dal,
      foodType: 'veg',
      isVeg: true,
      isAvailable: true,
      isBestseller: false,
      isRecommended: true,
      prepTimeMins: 8,
      variants: [],
      addons: [{ id: 'a_cheese', name: 'Stuffed Cheddar', price: 60 }],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `item_${generateRandomToken(10)}`,
      restaurantId,
      categoryId: rice.id,
      name: 'Hyderabadi Chicken Dum Biryani',
      description: 'Aged basmati layered with spiced tender chicken, saffron milk, and caramelized shallots.',
      price: 480,
      imageUrl: SAMPLE_FOOD_IMAGES.biryani,
      foodType: 'nonVeg',
      isVeg: false,
      isAvailable: true,
      isBestseller: true,
      isRecommended: true,
      prepTimeMins: 22,
      variants: [
        { id: 'v_single', name: 'Single Portion', priceDelta: 0 },
        { id: 'v_handi', name: 'Family Clay Handi', priceDelta: 360 },
      ],
      addons: [
        { id: 'a_raita', name: 'Burani Raita', price: 65 },
        { id: 'a_egg', name: 'Roasted Boiled Egg', price: 40 },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `item_${generateRandomToken(10)}`,
      restaurantId,
      categoryId: desserts.id,
      name: 'Warm Pistachio Gulab Jamun',
      description: 'Golden khoya dumplings steeped in saffron rose syrup with crushed pistachios.',
      price: 210,
      imageUrl: SAMPLE_FOOD_IMAGES.dessert,
      foodType: 'veg',
      isVeg: true,
      isAvailable: true,
      isBestseller: false,
      isRecommended: true,
      prepTimeMins: 10,
      variants: [],
      addons: [{ id: 'a_ice', name: 'Vanilla Bean Gelato Scoop', price: 90 }],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: `item_${generateRandomToken(10)}`,
      restaurantId,
      categoryId: beverages.id,
      name: 'Alphonso Saffron Mango Lassi',
      description: 'Churned probiotic yogurt blended with Alphonso mango pulp and Kashmiri saffron.',
      price: 190,
      imageUrl: SAMPLE_FOOD_IMAGES.dessert,
      foodType: 'veg',
      isVeg: true,
      isAvailable: true,
      isBestseller: true,
      isRecommended: false,
      prepTimeMins: 6,
      variants: [],
      addons: [],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const path = `restaurants/${restaurantId}/categories`;
  try {
    const batch = writeBatch(db);
    categories.forEach((cat) => {
      batch.set(doc(db, `restaurants/${restaurantId}/categories/${cat.id}`), cat);
    });
    items.forEach((item) => {
      batch.set(doc(db, `restaurants/${restaurantId}/menuItems/${item.id}`), item);
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
