import {
  Injectable,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import * as os from 'os';
import * as fs from 'fs';
import * as path from 'path';
import { PrismaService } from '../../prisma/prisma.service';
import { QUEUE_ADMISSION_CONFIG } from './queue-admission.config';
import {
  LoadProtectionState,
  ServerResourceMetrics,
} from '@muslim-cave/types';

@Injectable()
export class ServerLoadProtectionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ServerLoadProtectionService.name);
  private sampleTimer: NodeJS.Timeout | null = null;

  // Cached Metrics & State
  private currentState: LoadProtectionState = 'NORMAL';
  private pauseReason: string | null = null;
  private isManuallyPaused = false;
  private isEmergencyStopped = false;
  private isAutoProtectionEnabled = true;

  // Hysteresis Recovery Tracking
  private recoveryStartedAt: number | null = null;

  // CPU measurement deltas
  private prevCpuTimes: { idle: number; total: number } | null = null;
  private prevCgroupCpu: { usageUsec: number; timestamp: number } | null = null;
  private cachedCpuPercent = 0;

  // Latest resource metrics
  private latestMetrics: ServerResourceMetrics = {
    cpuUsagePercentage: 0,
    ramUsagePercentage: 0,
    ramUsedMb: 0,
    ramTotalMb: 0,
    diskUsagePercentage: 20,
    diskAvailableMb: 25000,
    processingStorageMb: 0,
    isContainerCgroups: false,
    timestamp: new Date().toISOString(),
  };

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    this.logger.log('Initializing ServerLoadProtectionService...');
    // Initial sync with database state
    await this.syncPersistentState();

    // Take initial resource sample
    await this.sampleResources();

    // Start background sampling loop
    this.sampleTimer = setInterval(
      () => this.sampleResources(),
      QUEUE_ADMISSION_CONFIG.HEALTH_SAMPLE_INTERVAL_MS,
    );
  }

  onModuleDestroy() {
    if (this.sampleTimer) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
  }

  /**
   * Synchronizes manual pause & emergency stop flags from the persistent database.
   */
  private async syncPersistentState(): Promise<void> {
    try {
      const records = await this.prisma.systemStatus.findMany({
        where: {
          key: {
            in: [
              'queue:is_manually_paused',
              'queue:emergency_stop',
              'queue:auto_protection_enabled',
              'queue:protection_state',
              'queue:pause_reason',
            ],
          },
        },
      });

      for (const rec of records) {
        if (rec.key === 'queue:is_manually_paused') {
          this.isManuallyPaused = rec.value === 'true';
        } else if (rec.key === 'queue:emergency_stop') {
          this.isEmergencyStopped = rec.value === 'true';
        } else if (rec.key === 'queue:auto_protection_enabled') {
          this.isAutoProtectionEnabled = rec.value !== 'false';
        } else if (rec.key === 'queue:pause_reason') {
          this.pauseReason = rec.value || null;
        }
      }
    } catch (err: any) {
      this.logger.warn(`Failed to sync persistent queue state: ${err.message}`);
    }
  }

  /**
   * Continuously measures CPU, container RAM (cgroups), disk space, and evaluates state machine.
   */
  async sampleResources(): Promise<ServerResourceMetrics> {
    try {
      // 1. Measure CPU percentage
      const cpuPercent = this.calculateCpuUsage();
      this.cachedCpuPercent = cpuPercent;

      // 2. Measure RAM usage (Docker cgroups with os fallback)
      const ramMetrics = this.calculateMemoryUsage();

      // 3. Measure Disk Space via fs.statfs
      const diskMetrics = await this.calculateDiskSpace();

      // 4. Measure Processing Storage Directory size
      const storageMb = await this.measureStorageDirectoryMb();

      this.latestMetrics = {
        cpuUsagePercentage: Number(cpuPercent.toFixed(1)),
        ramUsagePercentage: Number(ramMetrics.usagePercent.toFixed(1)),
        ramUsedMb: Math.round(ramMetrics.usedMb),
        ramTotalMb: Math.round(ramMetrics.totalMb),
        diskUsagePercentage: Number(diskMetrics.usagePercent.toFixed(1)),
        diskAvailableMb: Math.round(diskMetrics.availableMb),
        processingStorageMb: Math.round(storageMb),
        isContainerCgroups: ramMetrics.isCgroup,
        timestamp: new Date().toISOString(),
      };

      // 5. Evaluate State Machine & Hysteresis
      await this.evaluateProtectionStateMachine();

      return this.latestMetrics;
    } catch (err: any) {
      this.logger.error(`Error sampling server resources: ${err.message}`);
      return this.latestMetrics;
    }
  }

  /**
   * Evaluates protection state machine with hysteresis.
   */
  private async evaluateProtectionStateMachine(): Promise<void> {
    const prevState = this.currentState;
    const now = Date.now();

    // Rule 1: Emergency Stop overrides everything
    if (this.isEmergencyStopped) {
      this.currentState = 'PROTECTED';
      this.pauseReason = 'EMERGENCY_STOP: System administrator initiated emergency stop';
      await this.persistStateTransition(prevState);
      return;
    }

    // Rule 2: Manual administrative pause cannot be overridden by automatic recovery
    if (this.isManuallyPaused) {
      this.currentState = 'PROTECTED';
      // keep existing manual pause reason
      await this.persistStateTransition(prevState);
      return;
    }

    // If automatic protection is disabled by admin, keep NORMAL
    if (!this.isAutoProtectionEnabled) {
      this.currentState = 'NORMAL';
      this.pauseReason = null;
      await this.persistStateTransition(prevState);
      return;
    }

    const { cpuUsagePercentage, ramUsagePercentage, diskAvailableMb } = this.latestMetrics;
    const isCpuCritical = cpuUsagePercentage >= QUEUE_ADMISSION_CONFIG.CPU_PAUSE_PERCENT;
    const isRamCritical = ramUsagePercentage >= QUEUE_ADMISSION_CONFIG.RAM_PAUSE_PERCENT;
    const isDiskCritical = diskAvailableMb <= QUEUE_ADMISSION_CONFIG.MIN_AVAILABLE_DISK_MB;

    if (isCpuCritical || isRamCritical || isDiskCritical) {
      // Critical threshold reached -> Enter PROTECTED state immediately
      this.currentState = 'PROTECTED';
      this.recoveryStartedAt = null;

      const reasons: string[] = [];
      if (isCpuCritical) reasons.push(`High CPU utilization (${cpuUsagePercentage}% >= ${QUEUE_ADMISSION_CONFIG.CPU_PAUSE_PERCENT}%)`);
      if (isRamCritical) reasons.push(`High RAM utilization (${ramUsagePercentage}% >= ${QUEUE_ADMISSION_CONFIG.RAM_PAUSE_PERCENT}%)`);
      if (isDiskCritical) reasons.push(`Low available disk space (${diskAvailableMb}MB <= ${QUEUE_ADMISSION_CONFIG.MIN_AVAILABLE_DISK_MB}MB)`);

      this.pauseReason = `AUTO_LOAD_PROTECTION: ${reasons.join(', ')}`;
    } else if (this.currentState === 'PROTECTED') {
      // Check if metrics have dropped below RECOVERY thresholds
      const isCpuSafe = cpuUsagePercentage <= QUEUE_ADMISSION_CONFIG.CPU_RECOVER_PERCENT;
      const isRamSafe = ramUsagePercentage <= QUEUE_ADMISSION_CONFIG.RAM_RECOVER_PERCENT;
      const isDiskSafe = diskAvailableMb >= QUEUE_ADMISSION_CONFIG.DISK_RECOVERY_THRESHOLD_MB;

      if (isCpuSafe && isRamSafe && isDiskSafe) {
        if (!this.recoveryStartedAt) {
          this.recoveryStartedAt = now;
          this.currentState = 'RECOVERING';
          this.pauseReason = `RECOVERING: Resources normalized. Holding for ${QUEUE_ADMISSION_CONFIG.RECOVERY_HOLD_SECONDS}s stabilization...`;
        }
      }
    } else if (this.currentState === 'RECOVERING') {
      const isCpuSafe = cpuUsagePercentage <= QUEUE_ADMISSION_CONFIG.CPU_RECOVER_PERCENT;
      const isRamSafe = ramUsagePercentage <= QUEUE_ADMISSION_CONFIG.RAM_RECOVER_PERCENT;

      if (!isCpuSafe || !isRamSafe) {
        // Spiked again during recovery hold
        this.currentState = 'PROTECTED';
        this.recoveryStartedAt = null;
        this.pauseReason = 'AUTO_LOAD_PROTECTION: Resource spiked during recovery stabilization';
      } else if (
        this.recoveryStartedAt &&
        now - this.recoveryStartedAt >= QUEUE_ADMISSION_CONFIG.RECOVERY_HOLD_SECONDS * 1000
      ) {
        // Recovery hold period passed successfully -> Return to NORMAL
        this.currentState = 'NORMAL';
        this.pauseReason = null;
        this.recoveryStartedAt = null;
        this.logger.log('ServerLoadProtection: Successfully recovered to NORMAL state.');
      }
    } else {
      // Normal state check for HIGH_LOAD warning state
      const isCpuWarning = cpuUsagePercentage >= QUEUE_ADMISSION_CONFIG.CPU_RECOVER_PERCENT + 10;
      const isRamWarning = ramUsagePercentage >= QUEUE_ADMISSION_CONFIG.RAM_RECOVER_PERCENT + 5;

      if (isCpuWarning || isRamWarning) {
        this.currentState = 'HIGH_LOAD';
        this.pauseReason = `HIGH_LOAD: CPU ${cpuUsagePercentage}%, RAM ${ramUsagePercentage}%`;
      } else {
        this.currentState = 'NORMAL';
        this.pauseReason = null;
      }
    }

    await this.persistStateTransition(prevState);
  }

  private async persistStateTransition(prevState: LoadProtectionState): Promise<void> {
    if (prevState !== this.currentState) {
      this.logger.warn(
        `Server Load Protection state changed: ${prevState} -> ${this.currentState} (${this.pauseReason || 'Normal operation'})`,
      );

      await this.prisma.systemStatus
        .upsert({
          where: { key: 'queue:protection_state' },
          create: { key: 'queue:protection_state', value: this.currentState },
          update: { value: this.currentState },
        })
        .catch(() => {});

      if (this.pauseReason) {
        await this.prisma.systemStatus
          .upsert({
            where: { key: 'queue:pause_reason' },
            create: { key: 'queue:pause_reason', value: this.pauseReason },
            update: { value: this.pauseReason },
          })
          .catch(() => {});
      }
    }
  }

  /**
   * Calculates CPU usage percentage, checking Docker cgroup quotas (v1 and v2)
   * when running inside containers, with graceful fallback to host os.cpus() deltas.
   */
  private calculateCpuUsage(): number {
    const now = Date.now();

    // 1. Check Docker cgroup v2 CPU quota and usage
    try {
      const cpuMaxPath = '/sys/fs/cgroup/cpu.max';
      const cpuStatPath = '/sys/fs/cgroup/cpu.stat';

      if (fs.existsSync(cpuMaxPath) && fs.existsSync(cpuStatPath)) {
        const [quotaStr, periodStr] = fs.readFileSync(cpuMaxPath, 'utf8').trim().split(/\s+/);
        if (quotaStr && quotaStr !== 'max' && periodStr) {
          const quota = parseInt(quotaStr, 10);
          const period = parseInt(periodStr, 10);

          if (!isNaN(quota) && !isNaN(period) && quota > 0 && period > 0) {
            const cores = quota / period;
            const statContent = fs.readFileSync(cpuStatPath, 'utf8');
            const match = statContent.match(/usage_usec\s+(\d+)/);

            if (match) {
              const currentUsageUsec = parseInt(match[1], 10);
              if (this.prevCgroupCpu) {
                const deltaUsageUsec = currentUsageUsec - this.prevCgroupCpu.usageUsec;
                const deltaTimeUsec = (now - this.prevCgroupCpu.timestamp) * 1000;

                this.prevCgroupCpu = { usageUsec: currentUsageUsec, timestamp: now };

                if (deltaTimeUsec > 0 && deltaUsageUsec >= 0) {
                  const pct = ((deltaUsageUsec / deltaTimeUsec) / cores) * 100;
                  return Math.min(100, Math.max(0, parseFloat(pct.toFixed(1))));
                }
              } else {
                this.prevCgroupCpu = { usageUsec: currentUsageUsec, timestamp: now };
                return 15.0; // initial container baseline
              }
            }
          }
        }
      }
    } catch {}

    // 2. Fallback to host-wide OS CPU delta
    const cpus = os.cpus();
    let idle = 0;
    let total = 0;

    for (const cpu of cpus) {
      for (const type in cpu.times) {
        total += (cpu.times as any)[type];
      }
      idle += cpu.times.idle;
    }

    if (!this.prevCpuTimes) {
      this.prevCpuTimes = { idle, total };
      return 10.0; // Initial baseline
    }

    const idleDelta = idle - this.prevCpuTimes.idle;
    const totalDelta = total - this.prevCpuTimes.total;
    this.prevCpuTimes = { idle, total };

    if (totalDelta <= 0) return this.cachedCpuPercent;

    const used = totalDelta - idleDelta;
    return Math.min(100, Math.max(0, (used / totalDelta) * 100));
  }

  /**
   * Calculates Memory usage reading Linux / Docker cgroups v1 & v2 with fallback to os.totalmem/freemem.
   */
  private calculateMemoryUsage(): { usagePercent: number; usedMb: number; totalMb: number; isCgroup: boolean } {
    try {
      // 1. Try cgroup v2
      const cgroup2UsagePath = '/sys/fs/cgroup/memory.current';
      const cgroup2MaxPath = '/sys/fs/cgroup/memory.max';

      if (fs.existsSync(cgroup2UsagePath) && fs.existsSync(cgroup2MaxPath)) {
        const rawUsage = fs.readFileSync(cgroup2UsagePath, 'utf8').trim();
        const rawMax = fs.readFileSync(cgroup2MaxPath, 'utf8').trim();
        const usedBytes = parseInt(rawUsage, 10);

        if (!isNaN(usedBytes) && rawMax !== 'max') {
          const maxBytes = parseInt(rawMax, 10);
          if (!isNaN(maxBytes) && maxBytes > 0) {
            const usedMb = usedBytes / (1024 * 1024);
            const totalMb = maxBytes / (1024 * 1024);
            return {
              usagePercent: (usedMb / totalMb) * 100,
              usedMb,
              totalMb,
              isCgroup: true,
            };
          }
        }
      }

      // 2. Try cgroup v1
      const cgroup1UsagePath = '/sys/fs/cgroup/memory/memory.usage_in_bytes';
      const cgroup1LimitPath = '/sys/fs/cgroup/memory/memory.limit_in_bytes';

      if (fs.existsSync(cgroup1UsagePath) && fs.existsSync(cgroup1LimitPath)) {
        const rawUsage = fs.readFileSync(cgroup1UsagePath, 'utf8').trim();
        const rawLimit = fs.readFileSync(cgroup1LimitPath, 'utf8').trim();
        const usedBytes = parseInt(rawUsage, 10);
        const limitBytes = parseInt(rawLimit, 10);

        // Docker sets ~9223372036854771712 if no limit is imposed
        if (!isNaN(usedBytes) && !isNaN(limitBytes) && limitBytes < 1e15) {
          const usedMb = usedBytes / (1024 * 1024);
          const totalMb = limitBytes / (1024 * 1024);
          return {
            usagePercent: (usedMb / totalMb) * 100,
            usedMb,
            totalMb,
            isCgroup: true,
          };
        }
      }
    } catch {}

    // 3. Fallback to host OS memory
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    const usedMb = usedMem / (1024 * 1024);
    const totalMb = totalMem / (1024 * 1024);
    return {
      usagePercent: (usedMb / totalMb) * 100,
      usedMb,
      totalMb,
      isCgroup: false,
    };
  }

  /**
   * Calculates Disk Space via fs.statfs (available in Node.js 18+).
   */
  private async calculateDiskSpace(): Promise<{ availableMb: number; usagePercent: number }> {
    try {
      const storageDir = path.resolve(process.cwd());
      if (typeof (fs.promises as any).statfs === 'function') {
        const stats = await (fs.promises as any).statfs(storageDir);
        const totalBytes = Number(stats.blocks) * Number(stats.bsize);
        const freeBytes = Number(stats.bavail) * Number(stats.bsize);
        const usedBytes = totalBytes - freeBytes;

        const availableMb = freeBytes / (1024 * 1024);
        const usagePercent = totalBytes > 0 ? (usedBytes / totalBytes) * 100 : 0;
        return { availableMb, usagePercent };
      }
    } catch {}

    // Safe fallback if statfs unavailable
    return { availableMb: 25000, usagePercent: 50.0 };
  }

  /**
   * Measures temporary and processing audio storage directory usage.
   */
  private async measureStorageDirectoryMb(): Promise<number> {
    try {
      const dirs = [
        path.resolve(process.cwd(), 'storage', 'audio'),
        path.join(os.tmpdir(), 'muslim_cave_separation'),
      ];

      let totalBytes = 0;
      for (const dir of dirs) {
        if (fs.existsSync(dir)) {
          const files = await fs.promises.readdir(dir).catch(() => []);
          for (const file of files) {
            const p = path.join(dir, file);
            const st = await fs.promises.stat(p).catch(() => null);
            if (st && st.isFile()) {
              totalBytes += st.size;
            }
          }
        }
      }
      return totalBytes / (1024 * 1024);
    } catch {
      return 0;
    }
  }

  // ==========================================
  // Public Decision Methods
  // ==========================================

  getProtectionState(): {
    state: LoadProtectionState;
    isManuallyPaused: boolean;
    isEmergencyStopped: boolean;
    pauseReason: string | null;
    metrics: ServerResourceMetrics;
  } {
    return {
      state: this.currentState,
      isManuallyPaused: this.isManuallyPaused,
      isEmergencyStopped: this.isEmergencyStopped,
      pauseReason: this.pauseReason,
      metrics: this.latestMetrics,
    };
  }

  /**
   * Determines if new processing jobs can be accepted into the waiting queue.
   */
  canAdmitJob(): { allowed: boolean; reason?: string } {
    if (this.isEmergencyStopped) {
      return { allowed: false, reason: 'Emergency Stop is currently active.' };
    }
    if (this.currentState === 'PROTECTED') {
      return {
        allowed: false,
        reason: this.pauseReason || 'System processing is temporarily paused for resource protection.',
      };
    }
    return { allowed: true };
  }

  /**
   * Determines if the worker can claim and start executing the next waiting job.
   */
  canClaimJob(): { allowed: boolean; reason?: string } {
    if (this.isEmergencyStopped) {
      return { allowed: false, reason: 'Emergency Stop active.' };
    }
    if (this.isManuallyPaused) {
      return { allowed: false, reason: 'Processing is manually paused by an administrator.' };
    }
    if (this.currentState === 'PROTECTED') {
      return { allowed: false, reason: this.pauseReason || 'System is under load protection.' };
    }
    return { allowed: true };
  }

  /**
   * Administrative control: Manually pauses processing.
   */
  async setManualPause(paused: boolean, reason?: string): Promise<void> {
    this.isManuallyPaused = paused;
    if (paused) {
      this.currentState = 'PROTECTED';
      this.pauseReason = `MANUAL_PAUSE: ${reason || 'Administrator manually paused processing'}`;
    } else {
      this.pauseReason = null;
      await this.sampleResources();
    }

    await this.prisma.systemStatus.upsert({
      where: { key: 'queue:is_manually_paused' },
      create: { key: 'queue:is_manually_paused', value: String(paused) },
      update: { value: String(paused) },
    });

    if (reason) {
      await this.prisma.systemStatus.upsert({
        where: { key: 'queue:pause_reason' },
        create: { key: 'queue:pause_reason', value: this.pauseReason || '' },
        update: { value: this.pauseReason || '' },
      });
    }
  }

  /**
   * Administrative control: Emergency stop.
   */
  async setEmergencyStop(enabled: boolean): Promise<void> {
    this.isEmergencyStopped = enabled;
    if (enabled) {
      this.currentState = 'PROTECTED';
      this.pauseReason = 'EMERGENCY_STOP: Processing halted immediately by administrator';
    } else {
      this.pauseReason = null;
      await this.sampleResources();
    }

    await this.prisma.systemStatus.upsert({
      where: { key: 'queue:emergency_stop' },
      create: { key: 'queue:emergency_stop', value: String(enabled) },
      update: { value: String(enabled) },
    });
  }

  /**
   * Administrative control: Toggle automatic load protection.
   */
  async setAutoProtectionEnabled(enabled: boolean): Promise<void> {
    this.isAutoProtectionEnabled = enabled;
    await this.prisma.systemStatus.upsert({
      where: { key: 'queue:auto_protection_enabled' },
      create: { key: 'queue:auto_protection_enabled', value: String(enabled) },
      update: { value: String(enabled) },
    });
    await this.sampleResources();
  }
}
