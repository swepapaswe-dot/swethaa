const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    },
    actorName: {
      type: String,
      required: true,
      trim: true
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120
    },
    module: {
      type: String,
      enum: ['Auth', 'CRM', 'Projects', 'Employees', 'Attendance', 'Leave', 'Payroll', 'Tasks', 'Notifications'],
      required: true
    },
    details: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    }
  },
  { timestamps: true }
);

activityLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
