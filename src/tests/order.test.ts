import request from 'supertest';
import { app } from '../index';
import { prisma } from '../shared/utils/database';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../shared/config';

const SALT_ROUNDS = 10;

describe('Order Service Tests', () => {
  let adminToken: string;
  let partnerToken: string;
  let viewerToken: string;
  let partnerId: string;

  beforeAll(async () => {
    // Clear test data
    await prisma.ledger.deleteMany();
    await prisma.order.deleteMany();
    await prisma.partner.deleteMany();
    await prisma.user.deleteMany();
    await prisma.idempotencyKey.deleteMany();

    // Create test users
    const adminPassword = await bcrypt.hash('admin123', SALT_ROUNDS);
    const partnerPassword = await bcrypt.hash('partner123', SALT_ROUNDS);
    const viewerPassword = await bcrypt.hash('viewer123', SALT_ROUNDS);

    // Create admin user
    const adminUser = await prisma.user.create({
      data: {
        email: 'testadmin@example.com',
        password: adminPassword,
        role: 'ADMIN',
      },
    });

    // Create partner user
    const partnerUser = await prisma.user.create({
      data: {
        email: 'testpartner@example.com',
        password: partnerPassword,
        role: 'PARTNER',
        partner: {
          create: {
            name: 'Test Partner',
            totalBalance: 10000,
            availableBalance: 10000,
            reserveBalance: 0,
            reservePercentage: 10,
            isActive: true,
          },
        },
      },
      include: { partner: true },
    });

    partnerId = partnerUser.partner!.id;

    // Create viewer user
    const viewerUser = await prisma.user.create({
      data: {
        email: 'testviewer@example.com',
        password: viewerPassword,
        role: 'VIEWER',
      },
    });

    // Generate tokens
    adminToken = jwt.sign(
      {
        userId: adminUser.id,
        email: adminUser.email,
        role: adminUser.role,
      },
      config.jwt.secret,
      { expiresIn: '1h' },
    );

    partnerToken = jwt.sign(
      {
        userId: partnerUser.id,
        email: partnerUser.email,
        role: partnerUser.role,
        partnerId: partnerUser.partnerId,
      },
      config.jwt.secret,
      { expiresIn: '1h' },
    );

    viewerToken = jwt.sign(
      {
        userId: viewerUser.id,
        email: viewerUser.email,
        role: viewerUser.role,
      },
      config.jwt.secret,
      { expiresIn: '1h' },
    );
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Idempotency Tests', () => {
    const idempotencyKey = 'test-idempotency-key-123';

    test('should create order with idempotency key', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`)
        .set('Idempotency-Key', idempotencyKey)
        .send({
          amount: 1000,
          metadata: { product: 'Test Product' },
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.idempotencyKey).toBe(idempotencyKey);
    });

    test('should return same response for duplicate idempotency key', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`)
        .set('Idempotency-Key', idempotencyKey)
        .send({
          amount: 1000,
          metadata: { product: 'Test Product' },
        });

      expect(response.status).toBe(200); // Not 201 because it's cached
      expect(response.body.success).toBe(true);
    });

    test('should reject different payload with same idempotency key', async () => {
      const response = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`)
        .set('Idempotency-Key', idempotencyKey)
        .send({
          amount: 2000, // Different amount
          metadata: { product: 'Different Product' },
        });

      expect(response.status).toBe(409); // Conflict
    });
  });

  describe('Reserve Logic Tests', () => {
    test('should create reserve when order is processed', async () => {
      // First create an order
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`)
        .send({
          amount: 1000,
        });

      const orderId = orderResponse.body.data.id;

      // Process the order (admin only)
      const processResponse = await request(app)
        .post(`/api/orders/${orderId}/process`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(processResponse.status).toBe(200);
      expect(processResponse.body.success).toBe(true);

      // Check wallet balance
      const walletResponse = await request(app)
        .get(`/api/wallets/${partnerId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(walletResponse.status).toBe(200);

      const partner = walletResponse.body.data;

      // Reserve should be created (10% of 1000 = 100)
      // Available balance should decrease by 1000
      // Reserve balance should increase by 100
      expect(Number(partner.availableBalance)).toBe(9000); // 10000 - 1000
      expect(Number(partner.reserveBalance)).toBe(100);
    });
  });

  describe('Order Failure Tests', () => {
    test('should rollback reserve when provider fails', async () => {
      // Mock Math.random to force provider failure (10% chance of failure)
      const originalRandom = Math.random;
      Math.random = () => 0.05; // Always return value < 0.1 to force failure

      // Create an order
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`)
        .send({
          amount: 500,
        });

      const orderId = orderResponse.body.data.id;

      // Get wallet before processing
      const walletBefore = await request(app)
        .get(`/api/wallets/${partnerId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      const availableBefore = Number(walletBefore.body.data.availableBalance);
      const reserveBefore = Number(walletBefore.body.data.reserveBalance);

      // Process the order (should fail)
      const processResponse = await request(app)
        .post(`/api/orders/${orderId}/process`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(processResponse.status).toBe(200);
      expect(processResponse.body.data.order.status).toBe('FAILED');

      // Get wallet after processing
      const walletAfter = await request(app)
        .get(`/api/wallets/${partnerId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      const availableAfter = Number(walletAfter.body.data.availableBalance);
      const reserveAfter = Number(walletAfter.body.data.reserveBalance);

      // Balances should be rolled back
      expect(availableAfter).toBe(availableBefore);
      expect(reserveAfter).toBe(reserveBefore);

      // Restore Math.random
      Math.random = originalRandom;
    });
  });

  describe('Refund Flow Tests', () => {
    test('should refund order and restore balance', async () => {
      // First create and confirm an order
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`)
        .send({
          amount: 300,
        });

      const orderId = orderResponse.body.data.id;

      // Force provider success
      const originalRandom = Math.random;
      Math.random = () => 0.9; // Always return value > 0.1 for success

      // Process to confirm
      await request(app)
        .post(`/api/orders/${orderId}/process`)
        .set('Authorization', `Bearer ${adminToken}`);

      // Get wallet before refund
      const walletBefore = await request(app)
        .get(`/api/wallets/${partnerId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      const availableBefore = Number(walletBefore.body.data.availableBalance);

      // Refund the order
      const refundResponse = await request(app)
        .post(`/api/orders/${orderId}/refund`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(refundResponse.status).toBe(200);
      expect(refundResponse.body.data.status).toBe('REFUNDED');

      // Get wallet after refund
      const walletAfter = await request(app)
        .get(`/api/wallets/${partnerId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      const availableAfter = Number(walletAfter.body.data.availableBalance);

      // Available balance should increase by refund amount
      expect(availableAfter).toBe(availableBefore + 300);

      // Restore Math.random
      Math.random = originalRandom;
    });
  });

  describe('RBAC Tests', () => {
    test('partner should only see own orders', async () => {
      const response = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      // All orders should belong to the partner
      const orders = response.body.data.orders;
      orders.forEach((order: any) => {
        expect(order.partnerId).toBe(partnerId);
      });
    });

    test('viewer should have read-only access', async () => {
      // Try to create order (should fail)
      const createResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({
          amount: 1000,
        });

      expect(createResponse.status).toBe(403);

      // Try to process order (should fail)
      const processResponse = await request(app)
        .post(`/api/orders/some-id/process`)
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(processResponse.status).toBe(403);

      // Should be able to read orders
      const readResponse = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${viewerToken}`);

      expect(readResponse.status).toBe(200);
    });

    test('admin should have full access', async () => {
      // Create order as admin (with partner ID)
      const createResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          amount: 1000,
          partnerId: partnerId,
        });

      expect(createResponse.status).toBe(201);

      // Should be able to see all orders
      const ordersResponse = await request(app)
        .get('/api/orders')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(ordersResponse.status).toBe(200);
    });
  });

  describe('Ledger Audit Tests', () => {
    test('should create ledger entries for order lifecycle', async () => {
      // Create order
      const orderResponse = await request(app)
        .post('/api/orders')
        .set('Authorization', `Bearer ${partnerToken}`)
        .send({
          amount: 200,
        });

      const orderId = orderResponse.body.data.id;

      // Get ledgers for the order
      const ledgersResponse = await request(app)
        .get(`/api/orders/${orderId}/ledgers`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(ledgersResponse.status).toBe(200);
      expect(ledgersResponse.body.data.length).toBeGreaterThan(0);

      // Should have ORDER_CREATED event
      const hasOrderCreated = ledgersResponse.body.data.some(
        (ledger: any) => ledger.eventType === 'ORDER_CREATED',
      );
      expect(hasOrderCreated).toBe(true);
    });
  });
});
