const express = require('express');
const {
	analyzeFinance,
	analyzeWithAIController,
	extractReceiptTransaction,
	getFinancialAdvice
} = require('../controllers/aiController');

const router = express.Router();
router.get('/advice', getFinancialAdvice);
router.post('/receipt', extractReceiptTransaction);
router.post('/analyze', analyzeWithAIController);
router.post('/financial-analysis', analyzeFinance);
router.post('/insights', analyzeWithAIController);

module.exports = router;