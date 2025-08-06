const mongoose = require('mongoose');

const UpiTransactionSchema = new mongoose.Schema({
  description: { type: String, required: true },
  amount: { type: Number, required: true, min: 0 },
  type: { type: String, enum: ['Received', 'Sent'], required: true },
  date: { type: Date },
  isValid: { type: Boolean, default: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  checksum: { type: String, required: true },
}, { timestamps: true });

module.exports = mongoose.model('UpiTransaction', UpiTransactionSchema); 