# CorpFlow – Smart Company Management System

A full-stack company management web application built with **HTML, CSS, Vanilla JavaScript, Chart.js**, **Node.js / Express.js**, and **MongoDB / Mongoose**.

It features secure **bcrypt** password hashing, **JWT authentication in `httpOnly` `SameSite=Lax` cookies**, **strict server-side role-based access control (RBAC)**, CRM, linked Projects, EMS (Directory, Attendance, Leave Requests & Approvals, Salary History, and Printable Monthly Payslips), Tasks, and Smart Notifications (including automatic 24-hour deadline reminders).

---

## Features & Modules

- **Authentication (No Public Sign-Up)**
  - Admin & Employee login / logout via `POST /api/auth/login` and `POST /api/auth/logout`.
  - JWT stored exclusively in an `httpOnly`, `SameSite=Lax` cookie.
  - Admin creates and manages employee accounts.
  - Change Password modal for signed-in users.
- **Role-Based Dashboards**
  - **Admin Dashboard**: Total employees, clients, projects, tasks, today's check-ins, pending leave count, 4 live **Chart.js** charts (Tasks by Status, Projects Pipeline, Monthly Payroll Trend, Headcount by Department), upcoming deadlines, recent activity feed, and notifications.
  - **Employee Dashboard**: Personal tasks, completion progress chart, assigned clients count, today's attendance status, latest net salary, and recent alerts.
- **CRM (Client Management)**
  - Full CRUD for Admin (name, email, phone, company, project details, status, follow-up date, assigned employee).
  - Search & status filtering.
  - Employees can view **only** their assigned clients.
- **Projects**
  - Full CRUD for Admin, linked directly to CRM clients.
  - Project status (`Planning`, `In Progress`, `On Hold`, `Completed`, `Cancelled`), priority, timeline, budget, progress %, and assigned employees.
  - Live task completion counters (`completed / total`) per project.
- **EMS (Employee Management System)**
  - **Employee CRUD** (Admin): Employee ID, name, email, initial password, department, designation, phone, joining date, Basic Salary, Allowances, Deductions, status.
  - **Attendance Management**: Live clock card with Check-In / Check-Out for employees and Admin manual marking + monthly filtering.
  - **Leave Requests & Approvals**: Employees submit leave requests; Admin approves or rejects with optional notes (triggers instant notification).
  - **Salary History & Bulk Payroll**: Server-side formula `Net Salary = Basic Salary + Allowances - Deductions`, single payslip creation, or one-click bulk monthly payroll run for all active employees.
  - **Printable Monthly Payslips**: Clean corporate payslip modal with dedicated `@media print` stylesheet and amount-in-words summary.
- **Tasks**
  - Admin creates, edits, deletes, and assigns tasks with priority, optional project link, and deadline.
  - Employees see only their own tasks and update status (`Pending`, `In Progress`, `Completed`).
  - Automatic notification to Admin when an employee completes a task.
- **Notifications**
  - Task assignment alerts.
  - Automatic **deadline within 24 hours** reminders (deduplicated via `uniqueKey` in MongoDB, run on server startup, on interval, on login, and when fetching notifications).
  - Leave approved / rejected alerts.
  - Mark single or all notifications as read; live unread badge in sidebar & topbar bell dropdown.

---

## Folder Structure

```text
management/
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── middleware/
│   │   ├── auth.js
│   │   ├── errorHandler.js
│   │   └── validate.js
│   ├── models/
│   │   ├── ActivityLog.js
│   │   ├── Attendance.js
│   │   ├── Client.js
│   │   ├── Leave.js
│   │   ├── Notification.js
│   │   ├── Project.js
│   │   ├── Salary.js
│   │   ├── Task.js
│   │   └── User.js
│   ├── routes/
│   │   ├── attendanceRoutes.js
│   │   ├── authRoutes.js
│   │   ├── clientRoutes.js
│   │   ├── dashboardRoutes.js
│   │   ├── employeeRoutes.js
│   │   ├── leaveRoutes.js
│   │   ├── notificationRoutes.js
│   │   ├── projectRoutes.js
│   │   ├── salaryRoutes.js
│   │   └── taskRoutes.js
│   ├── services/
│   │   ├── activityService.js
│   │   ├── authService.js
│   │   ├── dashboardService.js
│   │   ├── notificationService.js
│   │   └── salaryService.js
│   └── server.js
├── frontend/
│   ├── css/
│   │   └── styles.css
│   ├── js/
│   │   ├── pages/
│   │   │   ├── crm.js
│   │   │   ├── dashboard.js
│   │   │   ├── ems.js
│   │   │   ├── notifications.js
│   │   │   ├── projects.js
│   │   │   └── tasks.js
│   │   ├── api.js
│   │   ├── app.js
│   │   ├── charts.js
│   │   ├── login.js
│   │   └── utils.js
│   ├── index.html
│   └── login.html
├── seed/
│   └── seed.js
├── tests/
│   └── api.test.js
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Prerequisites

- **Node.js** `>= 18`
- **MongoDB** (either [local MongoDB Community Server](https://www.mongodb.com/try/download/community) running on `127.0.0.1:27017` **or** a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster connection string)

---

## Installation & Running

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` (already pre-created for local dev) and update `MONGO_URI` and `JWT_SECRET`:
   ```env
   NODE_ENV=development
   PORT=5000
   MONGO_URI=mongodb://127.0.0.1:27017/corpflow
   JWT_SECRET=your_strong_random_secret_at_least_32_chars
   ```

3. **Seed demo data (1 Admin + 2 Employees + realistic data)**
   ```bash
   npm run seed
   ```
   To wipe and re-seed from scratch:
   ```bash
   npm run seed:reset
   ```

4. **Start the application**
   ```bash
   npm start
   ```
   For development auto-reload:
   ```bash
   npm run dev
   ```

5. **Open in browser**
   - App: `http://localhost:5000`
   - Login: `http://localhost:5000/login`

---

## Demo Login Credentials

| Role | Name | Email | Password |
|------|------|-------|----------|
| **Admin** | Arjun Mehta | `admin@corpflow.com` | `Admin@123` |
| **Employee 1** | Priya Sharma | `priya.sharma@corpflow.com` | `Employee@123` |
| **Employee 2** | Rohan Verma | `rohan.verma@corpflow.com` | `Employee@123` |

*(Quick-fill buttons are also available on the login screen for testing convenience.)*

---

## Running Automated Verification Tests

Make sure MongoDB is running, then execute:

```bash
npm test
```

The test suite (`tests/api.test.js`) seeds a separate test database (`corpflow_test` by default, or `TEST_MONGO_URI`), starts the Express server, and verifies authentication, `httpOnly` cookie flags, RBAC enforcement, CRM/Project/Employee/Salary/Leave/Task CRUD, server-side salary calculation, 24-hour deadline alerts, and cleanup.

---

## Manual Testing Checklist (by Build Order)

1. **Layout & Login**
   - Visit `http://localhost:5000` while logged out → redirects to `/login`.
   - Test responsive sidebar toggle on narrow viewports.
   - Sign in as Admin and verify the 4 KPI cards and 4 Chart.js charts render cleanly.
2. **Auth & Role Enforcement**
   - Verify no sign-up route exists.
   - Log out, log in as Priya (`priya.sharma@corpflow.com`), and confirm only her dashboard, assigned clients, own tasks, attendance, leaves, payslips, and notifications appear.
3. **CRM & Projects**
   - As Admin, create a client, edit status & follow-up date, assign to Priya, then create a project linked to that client.
   - Filter by status/client and search by keyword.
4. **EMS (Employees, Attendance, Leaves, Payslips)**
   - As Admin, add a new employee and confirm Net Salary preview equals `Basic + Allowances - Deductions`.
   - Check In / Check Out on the Attendance tab.
   - As Priya, submit a Leave request; as Admin, approve or reject with a note and verify Priya receives the notification.
   - Open a payslip and click **Print / Save PDF** to verify the standalone printable payslip layout.
5. **Tasks & Notifications**
   - As Admin, assign a task with a deadline **within the next 24 hours** to Priya.
   - Log in as Priya, check the bell dropdown and Notifications page for both **Task Assigned** and **Deadline Within 24 Hours** alerts, mark them as read, and update task status to `Completed`.
#   s w e t h a a  
 #   s w e t h a a  
 #   s w e t h a a  
 #   s w e t h a a  
 