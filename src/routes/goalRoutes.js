const express = require('express');
const controller = require('../controllers/goalController');

const router = express.Router();
router.route('/').get(controller.getGoals).post(controller.createGoal);
router.post('/allocate', controller.allocateSavingsToGoals);
router.route('/:id').get(controller.getGoalById).put(controller.updateGoal).delete(controller.deleteGoal);
router.post('/:id/deposit', controller.addAmountToGoal);
router.post('/:id/transfer', controller.transferGoalAmount);

module.exports = router;