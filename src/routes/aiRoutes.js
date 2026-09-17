const express = require('express');
const { getFinancialAdvice } = require('../controllers/aiController');

const router = express.Router();
router.get('/advice', getFinancialAdvice);

module.exports = router;