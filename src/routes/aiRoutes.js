const express = require('express');
const {
	analyzeFinance,
	analyzeWithAIController,
	getFinancialAdvice,
	chatBot,
	getPersonalityAnalysis
} = require('../controllers/aiController');

const router = express.Router();
router.get('/advice', getFinancialAdvice);
router.get('/personality', getPersonalityAnalysis);
router.post('/analyze', analyzeWithAIController);
router.post('/financial-analysis', analyzeFinance);
router.post('/insights', analyzeWithAIController);
router.post('/chat', chatBot);

module.exports = router;