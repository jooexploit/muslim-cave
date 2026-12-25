import { Test, TestingModule } from '@nestjs/testing';
import { RadioStationValidatorService } from './radio-station-validator.service';

describe('RadioStationValidatorService', () => {
  let service: RadioStationValidatorService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RadioStationValidatorService],
    }).compile();

    service = module.get<RadioStationValidatorService>(RadioStationValidatorService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should reject non-HTTPS URLs due to SSRF policy', async () => {
    const result = await service.testRadioStream('http://example.com/radio.mp3');
    expect(result.isReachable).toBe(false);
    expect(result.error).toContain('HTTPS');
  });

  it('should reject localhost and loopback IP addresses', async () => {
    const result = await service.testRadioStream('https://127.0.0.1:8000/stream');
    expect(result.isReachable).toBe(false);
    expect(result.error).toContain('restricted range');
  });

  it('should reject AWS / cloud metadata IP addresses', async () => {
    const result = await service.testRadioStream('https://169.254.169.254/latest/meta-data/');
    expect(result.isReachable).toBe(false);
    expect(result.error).toContain('restricted range');
  });

  it('should reject empty or invalid URLs', async () => {
    const result = await service.testRadioStream('');
    expect(result.isReachable).toBe(false);
    expect(result.error).toBeDefined();
  });
});
