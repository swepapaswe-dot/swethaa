const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    date: {
      // Normalized YYYY-MM-DD string for reliable unique per-day records without timezone drift
      type: String,
      required: true,
      match: [/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD']
    },
    checkIn: {
      type: String, // e.g. "09:15"
      default: ''
    },
    checkOut: {
      type: String, // e.g. "17:45"
      default: ''
    },
    status: {
      type: String,
      enum: ['Present', 'Late', 'Half Day', 'Absent', 'On Leave'],
      default: 'Present'
    },
    workHours: {
      type: Number,
      default: 0,
      min: 0,
      max: 24
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400
    },
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null
    }
  },
  { timestamps: true }
);

attendanceSchema.index({ employee: 1, date: 1 }, { unique: true });
attendanceSchema.index({ date: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
