const express = require('express');
const {
	analyzeFinance,
	analyzeWithAIController,
	getFinancialAdvice
} = require('../controllers/aiController');

const router = express.Router();
router.get('/advice', getFinancialAdvice);
router.post('/analyze', analyzeWithAIController);
router.post('/financial-analysis', analyzeFinance);
router.post('/insights', analyzeWithAIController);

module.exports = router;