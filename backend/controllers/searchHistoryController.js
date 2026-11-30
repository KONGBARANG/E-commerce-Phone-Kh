const SearchHistory = require('../models/searchHistoryModel');

const getMySearchHistory = async (req, res) => {
  const history = await SearchHistory.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  res.json(history);
};

const addSearchHistory = async (req, res) => {
  const query = typeof req.body.query === 'string' ? req.body.query.trim() : '';
  if (!query || query.length > 200) {
    return res.status(400).json({ message: 'Enter a search keyword no longer than 200 characters.' });
  }

  await SearchHistory.findOneAndUpdate(
    { user: req.user._id, query },
    { $set: { createdAt: new Date() } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  );
  const history = await SearchHistory.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  res.status(201).json(history);
};

const deleteSearchHistory = async (req, res) => {
  const result = await SearchHistory.findOneAndDelete({
    _id: req.params.id,
    user: req.user._id,
  });
  if (!result) return res.status(404).json({ message: 'Search history item not found.' });
  const history = await SearchHistory.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  res.json(history);
};

module.exports = { addSearchHistory, deleteSearchHistory, getMySearchHistory };
