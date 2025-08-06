const fs = require("fs");
const mammoth = require("mammoth");
const pdfParse = require("pdf-parse");
const UpiTransaction = require("../models/UpiTransaction");
const Income = require("../models/Income");
const Expense = require("../models/Expense");
const crypto = require("crypto");

const analyzeUPIStatement = async (req, res) => {
  const file = req.file;
  const userId = req.user && req.user._id ? req.user._id : req.user?.id;

  if (!file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  // Only handle PDF files for UPI parsing
  if (file.mimetype !== "application/pdf") {
    fs.unlinkSync(file.path);
    return res.status(200).json({ message: "Non-PDF file uploaded. No parsing done." });
  }

  // Compute checksum of file to prevent duplicate processing
  const dataBuffer = fs.readFileSync(file.path);
  const checksum = crypto.createHash("sha256").update(dataBuffer).digest("hex");

  // Check if this file (by checksum) was already processed for this user
  const existingChecksum = await UpiTransaction.findOne({ checksum, userId });
  if (existingChecksum) {
    fs.unlinkSync(file.path);
    return res.status(409).json({ error: "This file has already been processed." });
  }

  // Log mimetype and originalname for debugging
  console.log("Uploaded file:", file.originalname, "| mimetype:", file.mimetype);

  try {
    let text = "";
    // Only parse PDF (already checked above)
    const parsed = await pdfParse(dataBuffer);
    text = parsed.text;

    // Log the full extracted PDF text for debugging
    console.log("Extracted PDF text:\n", text);
    const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
    // Log the first 30 lines for debugging
    console.log("First 30 extracted lines:", lines.slice(0, 30));
    let income = 0;
    let expense = 0;
    const transactions = [];
    const invalidTransactions = [];
    let incomeAdded = 0;
    let expensesAdded = 0;
    const insertedIncomeKeys = new Set();
    const insertedExpenseKeys = new Set();
    const matchedLines = [];
    // Enhanced parsing for Paytm UPI statement lines like:
    // 'Received from John Doe (john@upi) ₹2500' or 'Sent to Flipkart (flipkart@icici) ₹799'
    const upiTransactions = [];
    // Flexible regex for Paytm UPI statement lines
    // Matches: 'Received from Name (upi@id) ₹amount', 'Sent to Name (upi@id) ₹amount', 'Received from Name ₹amount', 'Sent to Name ₹amount'
    const transactionPatterns = [
      /(Received from|Sent to)\s+([\w\s.]+)\s*\(([^)]+)\)?\s*[₹Rs\.]*\s*([\d,]+\.?\d*)/gi, // with UPI ID
      /(Received from|Sent to)\s+([\w\s.]+)\s*[₹Rs\.]*\s*([\d,]+\.?\d*)/gi // without UPI ID
    ];
    for (const line of lines) {
      const cleanLine = line.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      let matched = false;
      // Try with UPI ID
      let match;
      while ((match = transactionPatterns[0].exec(cleanLine)) !== null) {
        matched = true;
        const direction = match[1];
        const name = match[2].trim();
        const upiId = match[3] ? match[3].trim() : '';
        const amountStr = match[4].replace(/,/g, '');
        const amount = parseFloat(amountStr);
        const type = direction === 'Received from' ? 'Received' : 'Sent';
        const description = `${direction} ${name}${upiId ? ` (${upiId})` : ''}`;
        upiTransactions.push({
          description,
          amount,
          type,
          userId,
          checksum,
          date: new Date(), // <-- Add this line
        });
      }
      // Try without UPI ID if not matched
      if (!matched) {
        while ((match = transactionPatterns[1].exec(cleanLine)) !== null) {
          const direction = match[1];
          const name = match[2].trim();
          const amountStr = match[3].replace(/,/g, '');
          const amount = parseFloat(amountStr);
          const type = direction === 'Received from' ? 'Received' : 'Sent';
          const description = `${direction} ${name}`;
          upiTransactions.push({
            description,
            amount,
            type,
            userId,
            checksum,
            date: new Date(), // <-- Add this line
          });
        }
      }
    }
    // Save transactions to MongoDB
    if (upiTransactions.length > 0) {
      await UpiTransaction.insertMany(upiTransactions);
      // Also add to Income/Expense collections
      for (const txn of upiTransactions) {
        if (txn.type === 'Received') {
          // Avoid duplicate income
          const exists = await Income.findOne({ userId: txn.userId, amount: txn.amount, source: txn.description, upiLinked: true });
          if (!exists) {
            await Income.create({
              userId: txn.userId,
              source: txn.description,
              amount: txn.amount,
              upiLinked: true,
              date: new Date(),
            });
          }
        } else if (txn.type === 'Sent') {
          // Avoid duplicate expense
          const exists = await Expense.findOne({ userId: txn.userId, amount: txn.amount, category: txn.description, upiLinked: true });
          if (!exists) {
            await Expense.create({
              userId: txn.userId,
              category: txn.description,
              amount: txn.amount,
              upiLinked: true,
              date: new Date(),
            });
        }
      }
    }
    }
    // Fetch all transactions for this user
    const storedTransactions = await UpiTransaction.find({ userId }).sort({ createdAt: -1 });
    // Build structured transactions array
    const structuredTransactions = upiTransactions.map(txn => {
      // Try to extract date, account, upiId from description if possible
      // Example description: 'Received from Kalaivani N (9994575942@ptaxis)'
      let date = null;
      let account = null;
      let upiId = null;
      let name = null;
      const descMatch = txn.description.match(/(Received from|Sent to)\s+([\w\s.]+)\s*(?:\(([^)]+)\))?/i);
      if (descMatch) {
        name = descMatch[2]?.trim() || null;
        upiId = descMatch[3]?.trim() || null;
      }
      // Try to find account from description (e.g., 'Karur Vysa', 'State Bank')
      if (txn.description.match(/Karur Vysa/i)) account = 'Karur Vysa';
      else if (txn.description.match(/State Bank/i)) account = 'State Bank';
      // Try to extract date from the original lines (if available)
      // (This is a best-effort guess; for real accuracy, improve the regex and parsing above)
      return {
        date: date, // Could be improved if date is available in the line
        type: txn.type,
        amount: txn.type === 'Received' ? `+${txn.amount}` : `-${txn.amount}`,
        account: account,
        upiId: upiId,
        name: name,
        description: txn.description,
      };
    });
    return res.status(200).json(structuredTransactions);

    // Delete file after parsing (optional)
    fs.unlinkSync(file.path);

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to analyze file" });
  }
};

module.exports = { analyzeUPIStatement }; 