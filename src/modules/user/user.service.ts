import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../../shared/config';
import { logger } from '../../shared/utils/logger';
import { createError } from '../../shared/utils/errorHandler';
import {
  CreateUserInput,
  UpdateUserInput,
  LoginInput,
  AuthResponse,
} from './user.model';
import { prisma } from '../../shared/utils/database';

const SALT_ROUNDS = 10;

export const userService = {
  async createUser(input: CreateUserInput) {
    try {
      const hashedPassword = await bcrypt.hash(input.password, SALT_ROUNDS);

      const user = await prisma.user.create({
        data: {
          email: input.email,
          password: hashedPassword,
          role: input.role,
          partnerId: input.partnerId,
        },
        select: {
          id: true,
          email: true,
          role: true,
          partnerId: true,
          createdAt: true,
        },
      });

      logger.info('User created', { userId: user.id, email: user.email });
      return user;
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw createError('Email already exists', 400);
      }
      throw error;
    }
  },

  async login(input: LoginInput): Promise<AuthResponse> {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
      include: { partner: true },
    });

    if (!user) {
      throw createError('Invalid credentials', 401);
    }

    const isValidPassword = await bcrypt.compare(input.password, user.password);

    if (!isValidPassword) {
      throw createError('Invalid credentials', 401);
    }

    console.log('expires in', config.jwt.expiresIn);

    // @ts-ignore
    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        role: user.role,
        partnerId: user.partnerId,
      },
      config.jwt.secret,
      { expiresIn: '24h' },
    );

    logger.info('User logged in', { userId: user.id, email: user.email });

    return {
      token: token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        partnerId: user.partnerId || undefined,
      },
    };
  },

  async getUserById(id: string) {
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        role: true,
        partnerId: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw createError('User not found', 404);
    }

    return user;
  },

  async updateUser(id: string, input: UpdateUserInput) {
    try {
      const data: any = { ...input };

      if (input.password) {
        data.password = await bcrypt.hash(input.password, SALT_ROUNDS);
      }

      const user = await prisma.user.update({
        where: { id },
        data,
        select: {
          id: true,
          email: true,
          role: true,
          partnerId: true,
          updatedAt: true,
        },
      });

      logger.info('User updated', { userId: user.id });
      return user;
    } catch (error: any) {
      if (error.code === 'P2025') {
        throw createError('User not found', 404);
      }
      throw error;
    }
  },

  async deleteUser(id: string) {
    try {
      await prisma.user.delete({
        where: { id },
      });

      logger.info('User deleted', { userId: id });
      return { success: true };
    } catch (error: any) {
      if (error.code === 'P2025') {
        throw createError('User not found', 404);
      }
      throw error;
    }
  },

  async getAllUsers() {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        role: true,
        partnerId: true,
        createdAt: true,
        partner: {
          select: {
            name: true,
            totalBalance: true,
            availableBalance: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return users;
  },
};
