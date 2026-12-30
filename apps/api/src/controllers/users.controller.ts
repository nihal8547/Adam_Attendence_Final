import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import bcrypt from "bcryptjs";

export const getUsers = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const limit = req.query.limit ? Math.min(200, Math.max(1, parseInt(req.query.limit as string))) : 200;
    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, status: true, department: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: limit
    });
    res.json(users);
  } catch (error) {
    next(error);
  }
};

export const getSummary = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const [users, jobs, attendance] = await Promise.all([
      prisma.user.count(),
      prisma.job.count(),
      prisma.attendanceRecord.count()
    ]);
    res.json({ users, jobs, attendance });
  } catch (error) {
    next(error);
  }
};

export const createUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, email, role, department, password } = req.body;
    
    if (!name || !email || !role) {
      return res.status(400).json({ error: "Name, email, and role are required fields" });
    }

    // Check if email already exists
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return res.status(409).json({ error: "User with this email already exists" });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password || "Welcome123!", salt);

    const newUser = await prisma.user.create({
      data: {
        name,
        email,
        role,
        department,
        passwordHash: hashedPassword,
        status: "ACTIVE"
      },
      select: { id: true, name: true, email: true, role: true, department: true, status: true, createdAt: true }
    });

    res.status(201).json(newUser);
  } catch (error) {
    next(error);
  }
};
