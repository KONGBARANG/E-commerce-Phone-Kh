const assert = require('node:assert/strict');
const test = require('node:test');
const Product = require('../models/productModel');

const makeProduct = (price, oldPrice) => new Product({
  name: 'Test product',
  category: 'Accessories',
  price,
  oldPrice,
  image: 'https://example.com/product.jpg',
});

test('accepts product prices from $0.05 upward without an upper limit', async () => {
  await assert.doesNotReject(makeProduct(0.05, 0.06).validate());
  await assert.doesNotReject(makeProduct(1_000_000_000, 1_000_000_001).validate());
});

test('rejects product prices below $0.05', async () => {
  await assert.rejects(makeProduct(0.04).validate(), (error) => error.errors.price.kind === 'min');
  await assert.rejects(makeProduct(0.05, 0.04).validate(), (error) => error.errors.oldPrice.kind === 'min');
});
