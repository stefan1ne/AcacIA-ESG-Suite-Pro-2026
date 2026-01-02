
const User = require('../models/user.model');

// @desc    Get companies for a consultant
// @route   GET /api/companies
// @access  Private (Consultant)
exports.getMyCompanies = async (req, res) => {
    try {
        const companies = await User.find({ consultantId: req.user._id, role: 'company' });
        res.json(companies);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
};

// @desc    Activate a new company
// @route   POST /api/companies/activate
// @access  Private (Consultant)
exports.activateCompany = async (req, res) => {
    const { name, email, companyName } = req.body;
    
    // In a real app, you'd verify a payment from Stripe here
    
    if (!name || !email || !companyName) {
        return res.status(400).json({ message: 'Please provide name, email, and company name' });
    }

    try {
        const companyExists = await User.findOne({ email });

        if (companyExists) {
            return res.status(400).json({ message: 'A user with this email already exists' });
        }
        
        // Generate a random temporary password
        const tempPassword = Math.random().toString(36).slice(-8);

        const newCompany = await User.create({
            name,
            email,
            companyName,
            password: tempPassword, // User should reset this on first login
            role: 'company',
            consultantId: req.user._id,
            activationDate: new Date(),
            renewalDate: new Date(new Date().setFullYear(new Date().getFullYear() + 1)),
        });

        // In a real app, you would email the temp password to the user.
        console.log(`New company activated. Email: ${email}, Temp Password: ${tempPassword}`);

        res.status(201).json(newCompany);

    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Server error' });
    }
};