import { Role } from "../providers/UserProvider";

export const ROLE_PERMISSIONS: Record<Role, string[]> = {
  ADMIN: [
    "view_dashboard",
    "manage_users",
    "manage_roles",
    "view_attendance",
    "manage_jobs",
    "view_reports"
  ],
  SUPERVISOR: [
    "view_dashboard",
    "view_attendance",
    "manage_jobs"
  ],
  DRIVER: [
    "view_employee_dashboard",
    "submit_attendance",
    "view_assigned_jobs"
  ],
  EMPLOYEE: [
    "view_employee_dashboard",
    "submit_attendance",
    "view_assigned_jobs"
  ]
};

export const AVAILABLE_PERMISSIONS = [
  { id: "view_dashboard", label: "View Admin Dashboard" },
  { id: "view_employee_dashboard", label: "View Employee Portal" },
  { id: "manage_users", label: "Create & Edit Users" },
  { id: "manage_roles", label: "Manage Roles & Permissions" },
  { id: "view_attendance", label: "View Global Attendance" },
  { id: "submit_attendance", label: "Punch In / Out" },
  { id: "manage_jobs", label: "Create & Assign Jobs" },
  { id: "view_assigned_jobs", label: "View Own Assigned Jobs" },
  { id: "view_reports", label: "View Reports & Analytics" }
];
