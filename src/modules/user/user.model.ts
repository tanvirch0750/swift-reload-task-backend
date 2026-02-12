export type UserRole = 'ADMIN' | 'PARTNER' | 'VIEWER';

export interface CreateUserInput {
  email: string;
  password: string;
  role: UserRole;
  partnerId?: string;
}

export interface UpdateUserInput {
  email?: string;
  password?: string;
  role?: UserRole;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  user: {
    id: string;
    email: string;
    role: UserRole;
    partnerId?: string;
  };
}
