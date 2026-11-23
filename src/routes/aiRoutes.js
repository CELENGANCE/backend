const express = require('express');
const {
	analyzeFinance,
	analyzeWithAIController,
	getFinancialAdvice,
	chatBot,
	extractReceipt,
	getPersonalityAnalysis,
	//getFinancialHealth
} = require('../controllers/aiController');

const router = express.Router();
router.get('/advice', getFinancialAdvice);
router.get('/personality', getPersonalityAnalysis);
//router.get('/financial-health', getFinancialHealth);
router.post('/analyze', analyzeWithAIController);
router.post('/financial-analysis', analyzeFinance);
router.post('/insights', analyzeWithAIController);
router.post('/chat', chatBot);
router.post('/receipt', extractReceipt);

module.exports = router;