const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const pdfParse = require('pdf-parse');
const Tesseract = require('tesseract.js');
const mammoth = require('mammoth');
const sharp = require('sharp'); // Add at the top for image preprocessing
const Income = require('../models/Income');
const Expense = require('../models/Expense');
const UpiTransaction = require('../models/UpiTransaction'); // Added UpiTransaction model
const pdfPoppler = require('pdf-poppler'); // Added pdf-poppler

const upload = multer({ dest: path.join(__dirname, '../uploads/') });

// Helper: Preprocess image for better OCR accuracy
async function preprocessImage(imagePath) {
  const processedPath = imagePath + '_processed.png';
  await sharp(imagePath)
    .grayscale()
    .normalize()
    .toFile(processedPath);
  return processedPath;
}

// Helper: Extract text from image using Tesseract with preprocessing
async function extractTextFromImage(imagePath) {
  try {
    const processedPath = await preprocessImage(imagePath);
    const { data: { text } } = await Tesseract.recognize(processedPath, "eng", {
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@.()₹Rs.,- ' // Allow common UPI chars
    });
    fs.unlinkSync(processedPath); // Clean up processed image
    return text;
  } catch (err) {
    console.error("OCR error:", err);
    return "";
  }
}

// Helper: Extract text from Word document using mammoth
async function extractTextFromWord(docPath) {
  try {
    const result = await mammoth.extractRawText({ path: docPath });
    return result.value || "";
  } catch (err) {
    console.error("Word extract error:", err);
    return "";
  }
}

// Helper: Extract text from PDF using pdf-parse
async function extractTextFromPDF(pdfPath) {
  try {
    const buffer = fs.readFileSync(pdfPath);
    const data = await pdfParse(buffer);
    return data.text || "";
  } catch (err) {
    console.error("PDF extract error:", err);
    return "";
  }
}

// Helper: Convert PDF to images and run OCR on each page
async function extractTextFromPDFWithOCR(pdfPath) {
  const outputDir = pdfPath + '_pages';
  fs.mkdirSync(outputDir, { recursive: true });
  const opts = {
    format: 'png',
    out_dir: outputDir,
    out_prefix: 'page',
    page: null
  };
  await pdfPoppler.convert(pdfPath, opts);
  const files = fs.readdirSync(outputDir).filter(f => f.endsWith('.png'));
  let fullText = '';
  for (const file of files) {
    const imgPath = path.join(outputDir, file);
    const { data: { text } } = await Tesseract.recognize(imgPath, 'eng');
    fullText += '\n' + text;
    fs.unlinkSync(imgPath);
  }
  fs.rmdirSync(outputDir);
  return fullText;
}

// Helper: Detect file type by extension
function getFileType(filename) {
  const ext = path.extname(filename).toLowerCase();
  if ([".jpg", ".jpeg", ".png", ".bmp", ".gif", ".tiff", ".webp"].includes(ext)) return "image";
  if ([".pdf"].includes(ext)) return "pdf";
  if ([".doc", ".docx"].includes(ext)) return "word";
  return "unknown";
}

// Helper: Split OCR text into transaction blocks
function splitIntoTransactionBlocks(text) {
  // Try splitting by double newlines or known transaction delimiters
  let blocks = text.split(/\n\s*\n|(?=Paid to|Received from|UPI ID:|\d{2}[-/]\d{2}[-/]\d{2,4})/g);
  return blocks.map(b => b.trim()).filter(Boolean);
}

// Helper: Extract fields from a transaction block
function extractFieldsFromBlock(block) {
  // Date & Time
  const dateMatch = block.match(/(\d{2}[-/]\d{2}[-/]\d{2,4}(?: \d{2}:\d{2}:\d{2})?)/);
  const date = dateMatch ? new Date(dateMatch[1].replace(/\//g, '-')) : null;
  // UPI ID
  const upiIdMatch = block.match(/([\w.]+@[\w]+)/);
  const upiId = upiIdMatch ? upiIdMatch[1] : null;
  // Description
  let descMatch = block.match(/(Paid to [^\n]+|Received from [^\n]+|UPI ID: [^\n]+)/);
  let description = descMatch ? descMatch[0] : block.split('\n')[0];
  // Amount and Type
  let amount = null, type = null;
  // Try +Rs. or -Rs. or +₹ or -₹
  const amtMatch = block.match(/([+-]?)\s*(?:Rs\.?|₹)\s*([\d,]+\.?\d*)/);
  if (amtMatch) {
    amount = parseFloat(amtMatch[2].replace(/,/g, ''));
    type = amtMatch[1] === '+' ? 'Credit' : amtMatch[1] === '-' ? 'Debit' : null;
  }
  // Fallback: look for keywords
  if (!type) {
    if (/credit|credited|received/i.test(block)) type = 'Credit';
    else if (/debit|debited|sent|paid|withdrawn/i.test(block)) type = 'Debit';
  }
  // Tag (e.g., #Groceries)
  const tagMatch = block.match(/#(\w+)/);
  const tag = tagMatch ? tagMatch[1] : '';
  // Account (e.g., Karur Vysa Bank)
  const accountMatch = block.match(/(Karur Vysa|SBI|HDFC|ICICI|Axis|Bank)[^\n]*/i);
  const account = accountMatch ? accountMatch[0] : '';
  // Only return if we have at least upiId, amount, and type
  if (upiId && amount && type) {
    return { upiId, amount, type, date, description, tag, account };
  }
  return null;
}

// Bank name correction function (user-provided, robust)
function correctBankName(rawBankName) {
  if (!rawBankName) return rawBankName;
  const name = rawBankName.toLowerCase().replace(/[^a-z]/g, ''); // normalize input

  const bankMap = [
    { keywords: ["karurvys", "karurvysya"], name: "Karur Vysya Bank" },
    { keywords: ["statebank", "sbi"], name: "State Bank of India" },
    { keywords: ["airtel", "airtelpayments"], name: "Airtel Payments Bank" },
    { keywords: ["upilite", "lite"], name: "UPI Lite" },
    { keywords: ["icici"], name: "ICICI Bank" },
    { keywords: ["hdfc"], name: "HDFC Bank" },
    { keywords: ["axis"], name: "Axis Bank" },
    { keywords: ["yesbank"], name: "Yes Bank" },
    { keywords: ["kotak"], name: "Kotak Mahindra Bank" },
    { keywords: ["canara"], name: "Canara Bank" },
    { keywords: ["indusind"], name: "IndusInd Bank" },
    { keywords: ["idfc"], name: "IDFC First Bank" },
    { keywords: ["idbi"], name: "IDBI Bank" },
    { keywords: ["union"], name: "Union Bank of India" },
    { keywords: ["bob", "baroda"], name: "Bank of Baroda" },
    { keywords: ["iob", "indianoverseas"], name: "Indian Overseas Bank" },
    { keywords: ["indianbank"], name: "Indian Bank" },
    { keywords: ["pnb", "punjabnational"], name: "Punjab National Bank" }
  ];

  for (const bank of bankMap) {
    if (bank.keywords.some(keyword => name.includes(keyword))) {
      return bank.name;
    }
  }

  return rawBankName; // return original if no match found
}

// Main route: PDF upload and robust block-based extraction
router.post('/analyze-upi', upload.single('statement'), async (req, res) => {
  let filePath = null;
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded. Please use field name "statement".' });
    }
    filePath = req.file.path;
    const fileType = path.extname(req.file.originalname).toLowerCase();

    let text = '';
    if (fileType === '.pdf') {
      // Try pdf-parse first
      try {
        const buffer = fs.readFileSync(filePath);
        const data = await pdfParse(buffer);
        text = data.text || '';
      } catch (err) {
        text = '';
      }
      // If not enough transactions, fallback to OCR
      let blocks = splitIntoTransactionBlocks(text);
      let validTxns = blocks.map(extractFieldsFromBlock).filter(Boolean);
      if (validTxns.length < 5) {
        text = await extractTextFromPDFWithOCR(filePath);
      }
    } else if ([".jpg", ".jpeg", ".png", ".bmp", ".gif", ".tiff", ".webp"].includes(fileType)) {
      text = await extractTextFromImage(filePath);
    } else if ([".doc", ".docx"].includes(fileType)) {
      text = await extractTextFromWord(filePath);
    } else {
      fs.unlinkSync(filePath);
      return res.status(400).json({ error: "Unsupported file type. Please upload a PDF, image, or Word document." });
    }

    const blocks = splitIntoTransactionBlocks(text);
    const transactions = [];
    const skipped = [];
    for (const block of blocks) {
      const txn = extractFieldsFromBlock(block);
      if (txn) {
        // Correct bank name if needed
        txn.account = correctBankName(txn.account);
        transactions.push(txn);
      } else {
        skipped.push(block);
      }
    }
    // Log malformed/skipped blocks
    if (skipped.length > 0) {
      console.log('Skipped/Malformed blocks:', skipped);
    }

    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    // Insert into MongoDB (UPI, Income, Expense)
    const userId = req.user && req.user.id ? req.user.id : null;
    let incomeAdded = 0, expenseAdded = 0, upiAdded = 0;
    if (userId) {
      for (const txn of transactions) {
        // Save to UPI collection
        const upiExists = await UpiTransaction.findOne({ userId, upiId: txn.upiId, amount: txn.amount, date: txn.date, type: txn.type });
        if (!upiExists) {
          await UpiTransaction.create({
            userId,
            upiId: txn.upiId,
            type: txn.type,
            amount: txn.amount,
            date: txn.date || new Date(),
            account: txn.account,
            tag: txn.tag,
            description: txn.description
          });
          upiAdded++;
        }
        if (txn.type === 'Credit') {
          // Upsert into Income
          const exists = await Income.findOne({ userId, amount: txn.amount, source: txn.description, upiLinked: true });
          if (!exists) {
            await Income.create({
              userId,
              source: txn.description,
              amount: txn.amount,
              upiLinked: true,
              date: txn.date || new Date(),
            });
            incomeAdded++;
          }
        } else if (txn.type === 'Debit') {
          // Upsert into Expense
          const exists = await Expense.findOne({ userId, amount: txn.amount, category: txn.description, upiLinked: true });
          if (!exists) {
            await Expense.create({
              userId,
              category: txn.description,
              amount: txn.amount,
              upiLinked: true,
              date: txn.date || new Date(),
            });
            expenseAdded++;
          }
        }
      }
    }

    if (transactions.length === 0) {
      return res.status(200).json({
        message: "No UPI transactions found in the uploaded file.",
        transactions: [],
        skipped
      });
    }

    return res.status(200).json({
      message: `UPI transactions extracted successfully. Added to UPI: ${upiAdded}, Income: ${incomeAdded}, Expense: ${expenseAdded}`,
      transactions,
      skipped
    });
  } catch (err) {
    if (filePath && fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (cleanupErr) {}
    }
    console.error('Unexpected error in /analyze-upi:', err);
    return res.status(500).json({ error: "Failed to analyze file", details: err.message });
  }
});

// GET all UPI transactions for user
router.get('/transactions', async (req, res) => {
  const userId = req.user && req.user.id ? req.user.id : null;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const txns = await UpiTransaction.find({ userId });
  res.json(txns);
});
// GET only income (Credit) transactions
router.get('/income', async (req, res) => {
  const userId = req.user && req.user.id ? req.user.id : null;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const txns = await UpiTransaction.find({ userId, type: 'Credit' });
  res.json(txns);
});
// GET only expense (Debit) transactions
router.get('/expense', async (req, res) => {
  const userId = req.user && req.user.id ? req.user.id : null;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const txns = await UpiTransaction.find({ userId, type: 'Debit' });
  res.json(txns);
});

// Save transactions (replace all for user)
router.post('/saveTransactions', async (req, res) => {
  const userId = req.user && req.user.id ? req.user.id : req.body.userId;
  let transactions = req.body.transactions;
  if (!userId || !Array.isArray(transactions)) {
    return res.status(400).json({ error: 'Missing userId or transactions array' });
  }
  // Filter out invalid transactions (all required fields)
  const valid = [];
  const invalid = [];
  for (const t of transactions) {
    // Map type to match schema
    let mappedType = t.type;
    if (mappedType === 'Credit') mappedType = 'Received';
    if (mappedType === 'Debit') mappedType = 'Sent';

    if (
      t.upiId &&
      mappedType &&
      t.amount !== undefined && t.amount !== null &&
      t.description &&
      userId &&
      (t.checksum || true)
    ) {
      valid.push({
        ...t,
        type: mappedType,
        userId,
        checksum: t.checksum || (t.upiId + '-' + t.amount + '-' + mappedType + '-' + (t.date || ''))
      });
    } else {
      invalid.push(t);
    }
  }
  console.log('Valid transactions to save:', valid);
  if (invalid.length > 0) {
    console.log('Invalid transactions skipped:', invalid);
  }
  if (valid.length === 0) {
    return res.status(400).json({ error: 'No valid transactions to save' });
  }
  try {
    // Remove all previous for this user
    await UpiTransaction.deleteMany({ userId });
    // Insert new
    await UpiTransaction.insertMany(valid);
    res.json({ message: 'Transactions saved' });
  } catch (err) {
    console.error('Failed to save transactions:', err);
    res.status(500).json({ error: 'Failed to save transactions', details: err.message });
  }
});

// Get all transactions for user
router.get('/getTransactions', async (req, res) => {
  const userId = req.user && req.user.id ? req.user.id : req.query.userId;
  if (!userId) return res.status(400).json({ error: 'Missing userId' });
  try {
    const txns = await UpiTransaction.find({ userId });
    res.json(txns);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch transactions', details: err.message });
  }
});

// Clear all transactions for user
router.delete('/clearTransactions', async (req, res) => {
  const userId = req.user && req.user.id ? req.user.id : req.body.userId;
  if (!userId) return res.status(400).json({ error: 'Missing userId' });
  try {
    await UpiTransaction.deleteMany({ userId });
    res.json({ message: 'Transactions cleared' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to clear transactions', details: err.message });
  }
});

module.exports = router;