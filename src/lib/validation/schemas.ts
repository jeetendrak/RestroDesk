import { z } from 'zod';
import { isValidLogoSource, LOGO_MAX_STORAGE_CHARS } from '../utils/logoImage';

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function generateRandomToken(length = 24): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const array = new Uint8Array(length);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => chars[byte % chars.length]).join('');
}

export const registerSchema = z
  .object({
    displayName: z.string().min(2, 'Name must be at least 2 characters').max(100),
    email: z.string().email('Enter a valid email address').max(200),
    password: z.string().min(6, 'Password must be at least 6 characters').max(100),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const onboardingSchema = z.object({
  name: z.string().min(2, 'Restaurant name is required').max(120),
  logoUrl: z
    .string()
    .max(LOGO_MAX_STORAGE_CHARS, 'Logo data is too large. Please upload a smaller image or URL.')
    .refine(isValidLogoSource, 'Enter a valid http(s) image URL or upload an image file'),
  description: z.string().max(500),
  address: z.string().min(3, 'Address is required').max(300),
  phone: z.string().min(5, 'Contact number is required').max(40),
  email: z.string().email('Enter a valid restaurant email').max(200),
  cuisineType: z.string().min(2, 'Cuisine type is required').max(100),
  openingHours: z.string().min(2, 'Opening hours required').max(120),
  currency: z.string().min(3).max(10),
  timezone: z.string().min(2).max(64),
  gstEnabled: z.boolean(),
  gstRate: z.number().min(0).max(50),
  serviceChargeEnabled: z.boolean(),
  serviceChargeRate: z.number().min(0).max(30),
  upiId: z.string().max(120),
  upiPayeeName: z.string().max(120),
  upiInstructions: z.string().max(300),
  accentColor: z.string().max(20),
  themeMode: z.enum(['warm-ivory', 'midnight-gold']),
});

export const categorySchema = z.object({
  name: z.string().min(1, 'Category name is required').max(80),
  description: z.string().max(240).optional().default(''),
  sortOrder: z.coerce.number().int().min(0).max(999),
  isActive: z.boolean(),
});

export const menuItemSchema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  name: z.string().min(1, 'Item name is required').max(120),
  description: z.string().max(500).optional().default(''),
  price: z.coerce.number().min(0, 'Price cannot be negative').max(100000),
  imageUrl: z.string().max(500).optional().default(''),
  foodType: z.enum(['veg', 'nonVeg']),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean(),
  isBestseller: z.boolean(),
  isRecommended: z.boolean(),
  prepTimeMins: z.coerce.number().int().min(1).max(180),
});

export const tableSchema = z.object({
  tableNumber: z.string().min(1, 'Table number is required').max(30),
  name: z.string().min(1, 'Table name is required').max(60),
  capacity: z.coerce.number().int().min(1).max(40),
  location: z.string().max(80).optional().default('Main Hall'),
  status: z.enum(['available', 'occupied', 'reserved', 'cleaning']).default('available'),
  isActive: z.boolean().default(true),
});

export const staffInviteSchema = z.object({
  name: z.string().min(2, 'Staff name is required').max(100),
  email: z.string().email('Valid email is required').max(200),
  role: z.enum(['admin', 'manager', 'kitchen', 'waiter', 'cashier']),
});
