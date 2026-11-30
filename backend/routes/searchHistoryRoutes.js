const express = require('express');
const {
  addSearchHistory,
  deleteSearchHistory,
  getMySearchHistory,
} = require('../controllers/searchHistoryController');
const { requireAuth } = require('../utils/auth');
const validateObjectBody = require('../middleware/validateObjectBody');

const router = express.Router();
router.get('/mine', requireAuth, getMySearchHistory);
router.post('/mine', requireAuth, validateObjectBody, addSearchHistory);
router.delete('/mine/:id', requireAuth, deleteSearchHistory);

module.exports = router;
