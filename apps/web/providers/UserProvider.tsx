"use client";

import React, { createContext, useContext, useState, ReactNode } from "react";

export type Role = "ADMIN" | "SUPERVISOR" | "DRIVER" | "EMPLOYEE";

interface UserContextType {
  role: Role;
  setRole: (role: Role) => void;
  userName: string;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>("ADMIN");

  // Determine mock user name based on role
  let userName = "System Admin";
  if (role === "SUPERVISOR") userName = "Muneer P";
  if (role === "DRIVER") userName = "Faisal Khan";
  if (role === "EMPLOYEE") userName = "Ahmed Ali";

  return (
    <UserContext.Provider value={{ role, setRole, userName }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useUser must be used within a UserProvider");
  }
  return context;
}
