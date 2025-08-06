const express = require('express');
const router = express.Router();
const multer = require('multer');
const { analyzeUPIStatement } = require('../controllers/pdfAnalysis');

const upload = multer({ dest: 'uploads/' });

router.post('/analyze-upi', upload.single('statement'), analyzeUPIStatement);

module.exports = router;
