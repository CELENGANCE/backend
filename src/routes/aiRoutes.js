const express = require('express');
const {
	analyzeFinance,
	getFinancialAdvice,
	chatBot,
	extractReceipt,
	getPersonalityAnalysis,
	getFinancialHealth,
	extractReceiptTransaction
} = require('../controllers/aiController');

const router = express.Router();
router.get('/advice', getFinancialAdvice);
router.get('/personality', getPersonalityAnalysis);
//router.get('/financial-health', getFinancialHealth);
router.post('/financial-analysis', analyzeFinance);
router.post('/chat', chatBot);
router.post('/receipt', extractReceiptTransaction);
router.post('/receipt/image', extractReceipt);

module.exports = router;
