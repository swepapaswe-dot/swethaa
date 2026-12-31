const mongoose = require('mongoose');

const salarySchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    month: {
      type: Number,
      required: true,
      min: 1,
      max: 12
    },
    year: {
      type: Number,
      required: true,
      min: 2020,
      max: 2100
    },
    basicSalary: {
      type: Number,
      required: true,
      min: [0, 'Basic salary cannot be negative']
    },
    allowances: {
      type: Number,
      default: 0,
      min: [0, 'Allowances cannot be negative']
    },
    deductions: {
      type: Number,
      default: 0,
      min: [0, 'Deductions cannot be negative']
    },
    netSalary: {
      type: Number,
      required: true
    },
    status: {
      type: String,
      enum: ['Pending', 'Processed', 'Paid'],
      default: 'Paid'
    },
    paymentDate: {
      type: Date,
      default: Date.now
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500
    },
    payslipNumber: {
      type: String,
      unique: true,
      required: true
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

salarySchema.index({ employee: 1, year: -1, month: -1 }, { unique: true });

salarySchema.pre('validate', function (next) {
  this.netSalary = Number(this.basicSalary || 0) + Number(this.allowances || 0) - Number(this.deductions || 0);
  if (this.netSalary < 0) {
    this.netSalary = 0;
  }
  next();
});

module.exports = mongoose.model('Salary', salarySchema);
