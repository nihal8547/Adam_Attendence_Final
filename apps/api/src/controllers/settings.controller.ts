import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";

export const getSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    let config = await prisma.systemConfig.findUnique({
      where: { id: "global" }
    });

    if (!config) {
      config = await prisma.systemConfig.create({
        data: { id: "global" }
      });
    }

    res.json(config);
  } catch (error) {
    next(error);
  }
};

export const updateSettings = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body;
    
    // Upsert to ensure it exists
    const config = await prisma.systemConfig.upsert({
      where: { id: "global" },
      update: data,
      create: { id: "global", ...data }
    });

    res.json(config);
  } catch (error) {
    next(error);
  }
};
