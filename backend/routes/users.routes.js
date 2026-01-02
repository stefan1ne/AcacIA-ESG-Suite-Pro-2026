const express = require('express');
const {
  getUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
  reassignCompany,
  recordManualRenewal,
} = require('../controllers/users.controller');
const { protect, authorize } = require('../middleware/auth.middleware');
const router = express.Router();

// 🔓 PUBLIC ROUTE - Get company name by ID (used by n8n workflow)
router.get('/public/by-id/:companyId', async (req, res) => {
  try {
    const { companyId } = req.params;
    const User = require('../models/user.model');
    const company = await User.findById(companyId);
    
    if (!company) {
      return res.status(404).json({ message: 'Company not found' });
    }
    
    // Return only public information
    res.json({
      _id: company._id,
      name: company.name,
      companyName: company.companyName,
      companyType: company.companyType,
      role: company.role
    });
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.use(protect);

// Azienda: aggiunta utente dipartimento
router.post('/company/:companyId/department-users', authorize('admin', 'company'), require('../controllers/users.controller').createDepartmentUser);

// Admin-only routes
router.route('/')
  .get(authorize('admin'), getUsers)
  .post(authorize('admin'), createUser);

// Lista utenti dipartimento di una azienda
router.get('/company/:companyId/department-users', authorize('admin', 'company'), async (req, res) => {
  const { companyId } = req.params;
  try {
    const users = await require('../models/user.model').find({ mainCompanyId: companyId, role: 'department_user' });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
});

router.route('/:id')
  .get(authorize('admin'), getUser)
  .put(authorize('admin'), updateUser)
  .delete(authorize('admin'), deleteUser);

router.put('/:id/reassign', authorize('admin'), reassignCompany);
router.put('/:id/manual-renewal', authorize('admin'), recordManualRenewal);

module.exports = router;