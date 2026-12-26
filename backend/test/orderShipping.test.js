const assert = require('node:assert/strict');
const test = require('node:test');
const { calculateShipping, canAdminDeleteOrder } = require('../controllers/orderController');

test('charges $2 for discounted order subtotals from $1 through below $300', () => {
  for (const subtotal of [1, 1.09, 1.1, 299, 299.99]) {
    assert.equal(calculateShipping(subtotal, 0), 2);
  }
});

test('shipping is free below $1 and at or above $300', () => {
  assert.equal(calculateShipping(0.99, 0), 0);
  assert.equal(calculateShipping(300, 0), 0);
  assert.equal(calculateShipping(500, 0), 0);
});

test('shipping threshold is based on subtotal after coupon discount', () => {
  assert.equal(calculateShipping(300, 299), 2);
  assert.equal(calculateShipping(300, 299.01), 0);
});

test('shipping rule applies regardless of runtime environment', () => {
  assert.equal(calculateShipping(100, 0), 2);
});

test('admins can delete cancelled unpaid orders without an active refund', () => {
  assert.equal(canAdminDeleteOrder({
    payment: 'KHQR',
    status: 'Cancelled',
    paymentStatus: 'Unpaid',
    refundStatus: 'NotRequired',
  }), true);
});

test('admins cannot delete paid, active, or refund-pending KHQR orders', () => {
  for (const order of [
    { status: 'Cancelled', paymentStatus: 'Paid', refundStatus: 'Requested' },
    { status: 'Pending', paymentStatus: 'Unpaid', refundStatus: 'NotRequired' },
    { status: 'Cancelled', paymentStatus: 'Unpaid', refundStatus: 'Requested' },
  ]) {
    assert.equal(canAdminDeleteOrder({ payment: 'KHQR', ...order }), false);
  }
});

test('COD order deletion remains available', () => {
  assert.equal(canAdminDeleteOrder({
    payment: 'COD',
    status: 'Pending',
    paymentStatus: 'Unpaid',
    refundStatus: 'NotRequired',
  }), true);
});
