const express = require('express');
const controller = require('../controllers/budgetController');

const router = express.Router();
router.route('/').get(controller.getBudgets).post(controller.createBudget);
router.route('/:id').put(controller.updateBudget).delete(controller.deleteBudget);

module.exports = router;