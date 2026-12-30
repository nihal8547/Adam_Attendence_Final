export type Role="ADMIN"|"SUPERVISOR"|"DRIVER"|"EMPLOYEE";
export const permissions:Record<Role,string[]>={
 ADMIN:["*"],SUPERVISOR:["jobs:read","jobs:update","attendance:read"],
 DRIVER:["jobs:read","jobs:update","attendance:self"],EMPLOYEE:["jobs:read","attendance:self"]
};
export const can=(role:Role,p:string)=>permissions[role]?.includes("*")||permissions[role]?.includes(p)||false;
