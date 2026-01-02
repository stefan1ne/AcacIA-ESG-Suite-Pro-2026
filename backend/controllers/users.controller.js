const User = require('../models/user.model');

// @desc    Crea un utente dipartimento per una azienda
// @route   POST /api/users/company/:companyId/department-users
// @access  Private (Admin)
exports.createDepartmentUser = async (req, res) => {
  const { companyId } = req.params;
  const { name, email, password, department, role } = req.body;
  try {
    // Verifica che l'azienda esista
    const company = await User.findById(companyId);
    if (!company || company.role !== 'company') {
      return res.status(404).json({ message: 'Company not found' });
    }

    // Verifica che l'utente non esista già
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    // Crea l'utente dipartimento, associando l'azienda tramite mainCompanyId
    const user = await User.create({
      name,
      email,
      password,
      role: role || 'department_user',
      mainCompanyId: companyId,
      department,
    });

    const userObject = user.toObject();
    delete userObject.password;
    res.status(201).json(userObject);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};
// @desc    Get all users
// @route   GET /api/users
// @access  Private (Admin)
exports.getUsers = async (req, res) => {
  try {
    const users = await User.find({});
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Get single user by ID
// @route   GET /api/users/:id
// @access  Private (Admin)
exports.getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Create a user
// @route   POST /api/users
// @access  Private (Admin)
exports.createUser = async (req, res) => {
  const { name, email, password, role, companyName, annualFee, isInternal, companyType, consultantId } = req.body;
  try {
    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const userData = {
      name,
      email,
      password,
      role,
      companyName: role === 'company' || role === 'consultant' ? companyName : undefined,
      annualFee: role === 'consultant' && !isInternal ? annualFee : undefined,
      isInternal: role === 'consultant' ? isInternal : undefined,
      companyType: role === 'company' ? companyType : undefined,
      consultantId: role === 'company' ? consultantId : undefined,
    };
    
    if (role === 'company') {
        userData.activationDate = new Date();
        userData.renewalDate = new Date(new Date().setFullYear(new Date().getFullYear() + 1));
    }

    const user = await User.create(userData);
    
    const userObject = user.toObject();
    delete userObject.password;
    
    res.status(201).json(userObject);
  } catch (error) {
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// @desc    Update a user
// @route   PUT /api/users/:id
// @access  Private (Admin)
exports.updateUser = async (req, res) => {
  const { name, email, role, companyName, password, annualFee, isInternal, companyType, consultantId } = req.body;
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    user.name = name ?? user.name;
    user.email = email ?? user.email;
    user.role = role ?? user.role;
    user.companyName = companyName ?? user.companyName;
    
    if (user.role === 'consultant') {
      user.isInternal = isInternal ?? user.isInternal;
      user.annualFee = user.isInternal ? undefined : annualFee ?? user.annualFee;
    }
    
     if (user.role === 'company') {
        user.companyType = companyType ?? user.companyType;
        user.consultantId = consultantId ?? user.consultantId;
    }

    if (password) {
        user.password = password;
    }

    const updatedUser = await user.save();
    
    const userObject = updatedUser.toObject();
    delete userObject.password;

    res.json(userObject);
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// @desc    Delete a user
// @route   DELETE /api/users/:id
// @access  Private (Admin)
exports.deleteUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    // Prevent admin from deleting themselves
    if(user.role === 'admin' && req.user.id === user.id) {
        return res.status(400).json({ message: 'Admin cannot delete their own account.' });
    }

    await user.deleteOne();
    res.json({ message: 'User removed' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};


// @desc    Reassign a company to a new consultant
// @route   PUT /api/users/:id/reassign
// @access  Private (Admin)
exports.reassignCompany = async (req, res) => {
    const { id } = req.params;
    const { newConsultantId } = req.body;

    if (!newConsultantId) {
        return res.status(400).json({ message: 'New consultant ID is required.' });
    }

    try {
        const company = await User.findById(id);
        if (!company || company.role !== 'company') {
            return res.status(404).json({ message: 'Company not found.' });
        }

        const newConsultant = await User.findById(newConsultantId);
        if (!newConsultant || newConsultant.role !== 'consultant') {
            return res.status(404).json({ message: 'New consultant not found.' });
        }

        company.consultantId = newConsultantId;
        await company.save();

        res.json(company);

    } catch (error) {
        console.error("Reassign error:", error);
        res.status(500).json({ message: 'Server error' });
    }
};


// @desc    Record manual renewal for a company
// @route   PUT /api/users/:id/manual-renewal
// @access  Private (Admin)
exports.recordManualRenewal = async (req, res) => {
    try {
        const company = await User.findById(req.params.id);
        if (!company || company.role !== 'company') {
            return res.status(404).json({ message: 'Company not found.' });
        }
        
        const consultant = await User.findById(company.consultantId);
        if (!consultant || !consultant.isInternal) {
            return res.status(403).json({ message: 'Can only manually renew companies of internal consultants.' });
        }

        company.renewalDate = new Date(new Date().setFullYear(new Date().getFullYear() + 1));
        await company.save();
        
        res.json(company);

    } catch (error) {
        console.error("Manual renewal error:", error);
        res.status(500).json({ message: 'Server error' });
    }
};