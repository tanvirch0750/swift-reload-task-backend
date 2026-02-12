export enum OrderStatus {
  PENDING = 'PENDING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED',
}

export interface CreateOrderInput {
  amount: number;
  partnerId?: string; // Optional, will use authenticated partner's ID if not provided
  metadata?: Record<string, any>;
}

export interface UpdateOrderInput {
  status?: OrderStatus;
  providerRef?: string;
  metadata?: Record<string, any>;
}

export interface OrderFilter {
  partnerId?: string;
  status?: OrderStatus;
  startDate?: Date;
  endDate?: Date;
  page?: number;
  limit?: number;
}

export interface SimulateProviderResponse {
  success: boolean;
  providerRef?: string;
  message?: string;
}
