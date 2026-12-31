const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    type: {
      type: String,
      enum: ['task_assigned', 'deadline_reminder', 'leave_approved', 'leave_rejected', 'leave_requested', 'task_completed', 'system'],
      default: 'system'
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600
    },
    relatedModel: {
      type: String,
      enum: ['Task', 'Leave', 'Project', 'Client', 'Salary', 'User', null],
      default: null
    },
    relatedId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null
    },
    isRead: {
      type: Boolean,
      default: false
    },
    readAt: {
      type: Date,
      default: null
    },
    uniqueKey: {
      type: String,
      default: undefined,
      sparse: true,
      unique: true
    }
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
