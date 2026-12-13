const express = require('express');
const controller = require('../controllers/notificationController');
const requireAdmin = require('../middlewares/requireAdmin');

const router = express.Router();
router.get('/stream', controller.streamNotifications);
router.get('/', controller.listNotifications);
router.post('/', requireAdmin, controller.createAnnouncement);
router.get('/history', requireAdmin, controller.listAdminNotifications);

module.exports = router;
