const mongoose = require('mongoose');

const clientSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Client name is required'],
      trim: true,
      maxlength: 100
    },
    email: {
      type: String,
      required: [true, 'Client email is required'],
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid client email address']
    },
    phone: {
      type: String,
      required: [true, 'Client phone is required'],
      trim: true,
      maxlength: 30
    },
    company: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: 120
    },
    projectDetails: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000
    },
    status: {
      type: String,
      enum: ['Lead', 'Negotiation', 'Active', 'Completed', 'Inactive'],
      default: 'Lead'
    },
    followUpDate: {
      type: Date,
      default: null
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    }
  },
  { timestamps: true }
);

clientSchema.index({ status: 1 });
clientSchema.index({ assignedTo: 1 });
clientSchema.index({ followUpDate: 1 });

module.exports = mongoose.model('Client', clientSchema);
