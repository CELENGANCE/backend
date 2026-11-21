const express = require('express');
const controller = require('../controllers/userControllers');

const router = express.Router();
router.get('/me', controller.getProfile);
router.put('/me', controller.updateProfile);
router.get('/dashboard', controller.dashboard);
router.get('/financial-profile', controller.getFinancialProfile);
router.put('/onboarding', controller.saveOnboarding);

module.exports = router;