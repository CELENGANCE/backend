const express = require('express');
const controller = require('../controllers/adminController');
const requireAdmin = require('../middlewares/requireAdmin');

const router = express.Router();
router.use(requireAdmin);
router.get('/dashboard', controller.getDashboard);
router.get('/members', controller.listMembers);
router.post('/members', controller.createMember);
router.patch('/members/:id', controller.updateMember);
router.patch('/members/:id/status', controller.setMemberStatus);
router.delete('/members/:id', controller.blockMember);
router.get('/ai-reviews', controller.listAiReviews);
router.patch('/ai-reviews/:id', controller.reviewAiAllocation);

module.exports = router;
