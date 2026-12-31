const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: 100
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address']
    },
    passwordHash: {
      type: String,
      required: true,
      select: false
    },
    role: {
      type: String,
      enum: ['admin', 'employee'],
      default: 'employee',
      required: true
    },
    department: {
      type: String,
      trim: true,
      default: 'General',
      maxlength: 80
    },
    designation: {
      type: String,
      trim: true,
      default: 'Staff',
      maxlength: 80
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      maxlength: 30
    },
    joiningDate: {
      type: Date,
      default: Date.now
    },
    basicSalary: {
      type: Number,
      default: 0,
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
    status: {
      type: String,
      enum: ['Active', 'On Leave', 'Inactive'],
      default: 'Active'
    },
    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

userSchema.virtual('netSalary').get(function () {
  return Math.max(0, (this.basicSalary || 0) + (this.allowances || 0) - (this.deductions || 0));
});

userSchema.virtual('initials').get(function () {
  if (!this.name) return 'CF';
  const parts = this.name.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
});

userSchema.index({ role: 1, status: 1 });
userSchema.index({ department: 1 });

module.exports = mongoose.model('User', userSchema);
