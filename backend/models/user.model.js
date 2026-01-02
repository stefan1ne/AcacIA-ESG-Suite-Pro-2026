const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  role: {
    type: String,
    enum: ['admin', 'consultant', 'company', 'auditor', 'department_user'],
    required: true,
  },
  // Company/Consultant/Auditor specific fields
  companyName: { type: String }, // Ragione Sociale
  companyVatId: { type: String }, // Partita IVA
  companyTaxId: { type: String }, // Codice Fiscale
  sector: { type: String }, // Settore merceologico
  address: { type: String }, // Indirizzo
  city: { type: String }, // Comune
  zipCode: { type: String }, // CAP
  province: { type: String }, // Provincia
  country: { type: String }, // Nazione
  pec: { type: String }, // PEC
  sdiCode: { type: String }, // Codice SDI
  companyType: {
    type: String,
    enum: ['benefit_corp', 'esrs_voluntary', 'esrs_mandatory'],
  },

  // Linkages
  consultantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  mainCompanyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  
  // Subscription info
  activationDate: { type: Date },
  renewalDate: { type: Date },
  
  // Consultant specific fee
  annualFee: { type: Number }, // in Euros
  isInternal: { type: Boolean, default: false },

  // Department user specific
  department: {
    type: String,
    enum: ['Financial', 'Legal', 'Sales', 'Management', 'Other'],
  },

  // Password reset
  resetPasswordToken: { type: String },
  resetPasswordExpire: { type: Date },
}, { timestamps: true });

// Encrypt password using bcrypt before saving
UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Method to match user-entered password to hashed password in database
UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);