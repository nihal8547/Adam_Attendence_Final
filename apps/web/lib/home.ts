/** The first page for each role. The admin dashboard is for admins only. */
export const homeFor = (role: string) =>
  role === "ADMIN" ? "/admin" : role === "SUPERVISOR" ? "/admin/attendance" : role === "DRIVER" ? "/driver" : "/employee";
