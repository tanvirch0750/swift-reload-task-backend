export interface WalletBalance {
  totalBalance: number;
  availableBalance: number;
  reserveBalance: number;
  reservePercentage: number;
}

export interface UpdateReserveInput {
  reservePercentage: number;
}
