const express = require('express');
const controller = require('../controllers/transController');

const router = express.Router();
router.get('/summary', controller.getSummary);
router.get('/spending-by-category', controller.getSpendingByCategory);
router.route('/').get(controller.getTransactions).post(controller.createTransaction);
router.route('/:id').get(controller.getTransactionById).put(controller.updateTransaction).delete(controller.deleteTransaction);

module.exports = router;