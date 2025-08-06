const UpiTransaction = require('../models/UpiTransaction');

// GET /api/upi - fetch all valid UPI transactions for the logged-in user
const getUpiTransactions = async (req, res) => {
  try {
    const userId = req.user.id;
    const transactions = await UpiTransaction.find({ isValid: true, userId });
    res.status(200).json(transactions);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch UPI transactions', error: error.message });
  }
};

module.exports = { getUpiTransactions };