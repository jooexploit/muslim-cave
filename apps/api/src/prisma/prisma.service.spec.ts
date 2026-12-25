import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  let service: PrismaService;

  beforeEach(() => {
    service = new PrismaService();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('ping', () => {
    it('should return connected: true with latencyMs when queryRaw succeeds', async () => {
      jest.spyOn(service, '$queryRaw').mockResolvedValue([{ '?column?': 1 }]);

      const result = await service.ping();

      expect(result.connected).toBe(true);
      expect(typeof result.latencyMs).toBe('number');
      expect(result.error).toBeUndefined();
    });

    it('should return connected: false with error when queryRaw fails', async () => {
      jest.spyOn(service, '$queryRaw').mockRejectedValue(new Error('Connection lost'));

      const result = await service.ping();

      expect(result.connected).toBe(false);
      expect(result.error).toBe('Connection lost');
      expect(result.latencyMs).toBeUndefined();
    });
  });
});
